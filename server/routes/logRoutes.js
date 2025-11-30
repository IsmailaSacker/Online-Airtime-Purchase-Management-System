const express = require("express");
const router = express.Router();
const ActivityLogger = require("../services/activityLogger");
const { verifyToken, isAdmin } = require("../middleware/auth");
const { createValidationMiddleware } = require("../middleware/queryValidation");

/**
 * GET /api/logs/test
 * Test route to check if ActivityLogger works (temporary - no auth)
 */
router.get("/test", async (req, res) => {
  try {
    console.log("🧪 Testing activity logs API...");

    const logs = await ActivityLogger.getActivityLogs({
      limit: 5,
      offset: 0,
    });

    res.json({
      success: true,
      message: "Activity logs test successful",
      count: logs.length,
      logs: logs,
    });
  } catch (error) {
    console.error("❌ Activity logs test failed:", error);
    res.status(500).json({
      success: false,
      message: "Activity logs test failed",
      error: error.message,
      stack: error.stack,
    });
  }
});

/**
 * GET /api/logs/activities
 * Get activity logs with filtering and pagination (Admin only)
 */
router.get(
  "/activities",
  verifyToken,
  isAdmin,
  createValidationMiddleware("activityLogs"),
  async (req, res) => {
    try {
      console.log(
        "📋 Fetching activity logs with validated query:",
        req.validatedQuery
      );

      const {
        userId,
        userType,
        activityCategory,
        startDate,
        endDate,
        riskLevel,
        isSuspicious,
        page,
        limit,
        offset,
      } = req.validatedQuery;

      console.log("📋 ActivityLogger.getActivityLogs params:", {
        userId,
        userType,
        activityCategory,
        startDate,
        endDate,
        riskLevel,
        isSuspicious,
        limit,
        offset,
      });

      const result = await ActivityLogger.getActivityLogs({
        userId,
        userType,
        activityCategory,
        startDate,
        endDate,
        riskLevel,
        isSuspicious,
        limit,
        offset,
        includeTotal: true,
      });

      console.log(
        "✅ Successfully fetched",
        result.data.length,
        "activity logs with total:",
        result.total
      );

      res.json({
        success: true,
        data: result.data,
        total: result.total,
        pagination: {
          page,
          limit,
          total: result.total,
          totalPages: result.totalPages,
          hasMore: result.data.length === limit,
        },
      });
    } catch (error) {
      console.error("❌ Error fetching activity logs:", error);
      console.error("❌ Stack trace:", error.stack);
      res.status(500).json({
        success: false,
        message: "Error fetching activity logs",
        error: error.message,
        stack: error.stack,
      });
    }
  }
);

/**
 * GET /api/logs/security-summary
 * Get security summary statistics (Admin only)
 */
router.get("/security-summary", verifyToken, isAdmin, async (req, res) => {
  try {
    const { days = 7 } = req.query;

    const summary = await ActivityLogger.getSecuritySummary(parseInt(days));

    // Calculate additional statistics
    const totalActivities = summary.reduce((sum, item) => sum + item.count, 0);
    const totalSuspicious = summary.reduce(
      (sum, item) => sum + item.suspicious_count,
      0
    );
    const suspiciousRate =
      totalActivities > 0
        ? ((totalSuspicious / totalActivities) * 100).toFixed(2)
        : 0;

    // Group by risk level
    const riskLevelStats = summary.reduce((acc, item) => {
      if (!acc[item.risk_level]) {
        acc[item.risk_level] = { count: 0, suspicious: 0 };
      }
      acc[item.risk_level].count += item.count;
      acc[item.risk_level].suspicious += item.suspicious_count;
      return acc;
    }, {});

    // Group by category
    const categoryStats = summary.reduce((acc, item) => {
      if (!acc[item.activity_category]) {
        acc[item.activity_category] = { count: 0, suspicious: 0 };
      }
      acc[item.activity_category].count += item.count;
      acc[item.activity_category].suspicious += item.suspicious_count;
      return acc;
    }, {});

    res.json({
      success: true,
      data: {
        period: `${days} days`,
        overview: {
          totalActivities,
          totalSuspicious,
          suspiciousRate: `${suspiciousRate}%`,
        },
        riskLevelBreakdown: riskLevelStats,
        categoryBreakdown: categoryStats,
        detailedStats: summary,
      },
    });
  } catch (error) {
    console.error("Error fetching security summary:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching security summary",
      error: error.message,
    });
  }
});

/**
 * GET /api/logs/user-activity/:userId
 * Get activity logs for a specific user (Admin/Manager only)
 */
router.get("/user-activity/:userId", verifyToken, isAdmin, async (req, res) => {
  try {
    const { userId } = req.params;
    const { days = 30, limit = 100 } = req.query;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const logs = await ActivityLogger.getActivityLogs({
      userId,
      startDate: startDate.toISOString(),
      limit: parseInt(limit),
    });

    // Calculate user activity summary
    const activitySummary = logs.reduce((acc, log) => {
      const category = log.activity_category;
      if (!acc[category]) {
        acc[category] = { count: 0, lastActivity: null };
      }
      acc[category].count++;
      if (
        !acc[category].lastActivity ||
        new Date(log.created_at) > new Date(acc[category].lastActivity)
      ) {
        acc[category].lastActivity = log.created_at;
      }
      return acc;
    }, {});

    res.json({
      success: true,
      data: {
        userId,
        period: `${days} days`,
        totalActivities: logs.length,
        activitySummary,
        recentActivities: logs.slice(0, 20), // Most recent 20 activities
      },
    });
  } catch (error) {
    console.error("Error fetching user activity:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching user activity",
      error: error.message,
    });
  }
});

/**
 * GET /api/logs/suspicious
 * Get all suspicious activities (Admin only)
 */
router.get("/suspicious", verifyToken, isAdmin, async (req, res) => {
  try {
    const { days = 7, limit = 100 } = req.query;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const logs = await ActivityLogger.getActivityLogs({
      isSuspicious: true,
      startDate: startDate.toISOString(),
      limit: parseInt(limit),
    });

    res.json({
      success: true,
      data: {
        period: `${days} days`,
        suspiciousActivities: logs,
        count: logs.length,
      },
    });
  } catch (error) {
    console.error("Error fetching suspicious activities:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching suspicious activities",
      error: error.message,
    });
  }
});

/**
 * POST /api/logs/mark-reviewed/:logId
 * Mark a log entry as reviewed (Admin only)
 */
router.post("/mark-reviewed/:logId", verifyToken, isAdmin, async (req, res) => {
  try {
    const { logId } = req.params;
    const { reviewedBy, notes } = req.body;

    // You might want to add a reviewed_by and reviewed_at columns to the activity_logs table
    // For now, we'll log this as a new activity
    await ActivityLogger.logAdmin({
      userId: req.user.id,
      userType: req.userType,
      userPhone: req.user.phone,
      userRole: req.userRole,
      action: "log_reviewed",
      resourceType: "activity_log",
      resourceId: logId,
      req,
      metadata: {
        reviewedBy,
        notes,
        originalLogId: logId,
      },
    });

    res.json({
      success: true,
      message: "Log entry marked as reviewed",
    });
  } catch (error) {
    console.error("Error marking log as reviewed:", error);
    res.status(500).json({
      success: false,
      message: "Error marking log as reviewed",
      error: error.message,
    });
  }
});

module.exports = router;

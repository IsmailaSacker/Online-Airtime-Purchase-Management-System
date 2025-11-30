const express = require("express");
const router = express.Router();
const ActivityLogger = require("../services/activityLogger");

/**
 * GET /api/test/logging
 * Test the activity logging system
 */
router.get("/logging", async (req, res) => {
  try {
    console.log("🧪 Testing activity logging system via API...");

    const testResult = await ActivityLogger.testLogging();

    if (testResult) {
      res.json({
        success: true,
        message: "Activity logging system is working correctly!",
        timestamp: new Date().toISOString(),
        tests: [
          "System activity logging",
          "Security event logging",
          "API request logging with mock data",
        ],
      });
    } else {
      res.status(500).json({
        success: false,
        message: "Activity logging system test failed",
      });
    }
  } catch (error) {
    console.error("Error testing logging system:", error);
    res.status(500).json({
      success: false,
      message: "Error testing activity logging system",
      error: error.message,
    });
  }
});

/**
 * GET /api/test/logs/recent
 * Get recent logs to verify logging is working
 */
router.get("/logs/recent", async (req, res) => {
  try {
    const logs = await ActivityLogger.getActivityLogs({
      limit: 10,
      offset: 0,
    });

    res.json({
      success: true,
      message: "Recent activity logs retrieved",
      count: logs.length,
      logs: logs,
    });
  } catch (error) {
    console.error("Error fetching recent logs:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching recent logs",
      error: error.message,
    });
  }
});

/**
 * POST /api/test/log-custom
 * Test custom logging with user-provided data
 */
router.post("/log-custom", async (req, res) => {
  try {
    const { message, userType = "anonymous", category = "system" } = req.body;

    await ActivityLogger.logActivity({
      userType,
      activityType: "custom_test",
      activityCategory: category,
      action: `custom_log_test: ${message || "no_message"}`,
      req,
      responseStatus: 200,
      metadata: {
        customTest: true,
        userMessage: message,
        timestamp: new Date().toISOString(),
      },
    });

    res.json({
      success: true,
      message: "Custom activity logged successfully",
      logged: {
        message,
        userType,
        category,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Error logging custom activity:", error);
    res.status(500).json({
      success: false,
      message: "Error logging custom activity",
      error: error.message,
    });
  }
});

module.exports = router;

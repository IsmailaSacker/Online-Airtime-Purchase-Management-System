const db = require("../config/database");
const dbService = require("./dbService");

/**
 * Activity Logging Service
 * Comprehensive logging system for security, audit, and monitoring
 */
class ActivityLogger {
  /**
   * Test function to verify activity logging works
   */
  static async testLogging() {
    try {
      console.log("🧪 Testing Activity Logger...");

      await this.logActivity({
        userType: "system",
        activityType: "system_test",
        activityCategory: "system",
        action: "logging_system_test",
        responseStatus: 200,
        responseMessage: "Activity logging test successful",
        metadata: {
          testTimestamp: new Date().toISOString(),
          version: "1.0.0",
        },
      });

      console.log("✅ Activity logging test completed successfully!");
      return true;
    } catch (error) {
      console.error("❌ Activity logging test failed:", error);
      return false;
    }
  }
  /**
   * Log any system activity
   * @param {Object} activityData - Activity information
   */
  static async logActivity({
    // User Information
    userId = null,
    userType = "anonymous",
    userPhone = null,
    userRole = null,

    // Activity Details
    activityType,
    activityCategory,
    action,
    resourceType = null,
    resourceId = null,

    // Request Information
    req = null, // Express request object
    ipAddress = null,
    userAgent = null,
    requestMethod = null,
    requestUrl = null,
    requestBody = null,

    // Response Information
    responseStatus = null,
    responseMessage = null,

    // Additional Context
    sessionId = null,
    deviceInfo = null,
    locationInfo = null,
    metadata = null,

    // Security
    riskLevel = "low",
    isSuspicious = false,
    securityFlags = null,
  }) {
    try {
      // Extract information from request object if provided
      if (req) {
        ipAddress = ipAddress || req.ip || req.connection.remoteAddress;
        userAgent = userAgent || req.get("User-Agent");
        requestMethod = requestMethod || req.method;
        requestUrl = requestUrl || req.originalUrl;
        sessionId = sessionId || req.sessionID;

        // Filter sensitive data from request body
        if (req.body && !requestBody) {
          requestBody = this.filterSensitiveData(req.body);
        }
      }

      // Convert userId to binary if it's a UUID string
      let userIdBinary = null;
      if (userId && typeof userId === "string") {
        try {
          userIdBinary = dbService.uuidToBinary(userId);
        } catch (error) {
          console.warn("Invalid UUID for user_id:", userId);
        }
      }

      const query = `
        INSERT INTO activity_logs (
          user_id, user_type, user_phone, user_role,
          activity_type, activity_category, action, resource_type, resource_id,
          ip_address, user_agent, request_method, request_url, request_body,
          response_status, response_message,
          session_id, device_info, location_info, metadata,
          risk_level, is_suspicious, security_flags
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      const values = [
        userIdBinary || null,
        userType || "anonymous",
        userPhone || null,
        userRole || null,
        activityType || "unknown",
        activityCategory || "system",
        action || "unknown_action",
        resourceType || null,
        resourceId || null,
        ipAddress || null,
        userAgent || null,
        requestMethod || null,
        requestUrl || null,
        requestBody ? JSON.stringify(requestBody) : null,
        responseStatus || null,
        responseMessage || null,
        sessionId || null,
        deviceInfo ? JSON.stringify(deviceInfo) : null,
        locationInfo ? JSON.stringify(locationInfo) : null,
        metadata ? JSON.stringify(metadata) : null,
        riskLevel || "low",
        isSuspicious || false,
        securityFlags ? JSON.stringify(securityFlags) : null,
      ];

      // Debug: Check for undefined values
      const undefinedIndexes = values
        .map((val, index) => (val === undefined ? index : null))
        .filter((i) => i !== null);
      if (undefinedIndexes.length > 0) {
        console.warn("⚠️ Undefined values found at indexes:", undefinedIndexes);
        console.warn("Values array:", values);
      }

      await db.execute(query, values);

      // Log to console for development
      console.log(
        `[ACTIVITY LOG] ${userType}:${
          userPhone || "anonymous"
        } - ${activityType} - ${action}`
      );
    } catch (error) {
      console.error("Error logging activity:", error);
      // Don't throw error to avoid breaking the main application flow
    }
  }

  /**
   * Log authentication activities
   */
  static async logAuth({
    userId,
    userType,
    userPhone,
    action, // 'login', 'logout', 'login_failed', 'token_refresh', 'password_reset'
    req,
    success = true,
    failureReason = null,
    metadata = null,
  }) {
    await this.logActivity({
      userId,
      userType,
      userPhone,
      activityType: "authentication",
      activityCategory: "auth",
      action,
      req,
      responseStatus: success ? 200 : 401,
      responseMessage: success ? "Authentication successful" : failureReason,
      riskLevel: success ? "low" : "medium",
      isSuspicious: !success,
      metadata,
    });
  }

  /**
   * Log purchase activities
   */
  static async logPurchase({
    userId,
    userPhone,
    action, // 'purchase_initiated', 'purchase_completed', 'purchase_failed'
    amount,
    packageId,
    transactionId,
    req,
    success = true,
    metadata = null,
  }) {
    await this.logActivity({
      userId,
      userType: "customer",
      userPhone,
      activityType: "purchase",
      activityCategory: "purchase",
      action,
      resourceType: "package",
      resourceId: packageId,
      req,
      responseStatus: success ? 200 : 400,
      metadata: {
        amount,
        transactionId,
        ...metadata,
      },
    });
  }

  /**
   * Log admin activities
   */
  static async logAdmin({
    userId,
    userType,
    userPhone,
    userRole,
    action, // 'customer_created', 'time_allocated', 'package_created', etc.
    resourceType,
    resourceId,
    req,
    metadata = null,
    riskLevel = "low",
  }) {
    await this.logActivity({
      userId,
      userType,
      userPhone,
      userRole,
      activityType: "admin_action",
      activityCategory: "admin",
      action,
      resourceType,
      resourceId,
      req,
      riskLevel,
      metadata,
    });
  }

  /**
   * Log customer activities
   */
  static async logCustomer({
    userId,
    userPhone,
    action, // 'profile_viewed', 'history_accessed', 'device_connected', etc.
    resourceType = null,
    resourceId = null,
    req,
    metadata = null,
  }) {
    await this.logActivity({
      userId,
      userType: "customer",
      userPhone,
      activityType: "customer_action",
      activityCategory: "customer",
      action,
      resourceType,
      resourceId,
      req,
      metadata,
    });
  }

  /**
   * Log system activities
   */
  static async logSystem({
    action, // 'server_started', 'database_backup', 'maintenance', etc.
    metadata = null,
    riskLevel = "low",
  }) {
    await this.logActivity({
      userType: "system",
      activityType: "system_event",
      activityCategory: "system",
      action,
      riskLevel,
      metadata,
    });
  }

  /**
   * Log security events
   */
  static async logSecurity({
    userId = null,
    userType = "anonymous",
    userPhone = null,
    action, // 'suspicious_activity', 'brute_force_attempt', 'unauthorized_access', etc.
    req,
    securityFlags = [],
    metadata = null,
  }) {
    await this.logActivity({
      userId,
      userType,
      userPhone,
      activityType: "security_event",
      activityCategory: "security",
      action,
      req,
      riskLevel: "high",
      isSuspicious: true,
      securityFlags,
      metadata,
    });
  }

  /**
   * Filter sensitive data from request bodies
   */
  static filterSensitiveData(data) {
    if (!data || typeof data !== "object") return data;

    const sensitiveFields = [
      "password",
      "token",
      "secret",
      "key",
      "pin",
      "otp",
      "card_number",
      "cvv",
      "ssn",
      "bank_account",
    ];

    const filtered = { ...data };

    for (const field of sensitiveFields) {
      if (filtered[field]) {
        filtered[field] = "[FILTERED]";
      }
    }

    return filtered;
  }

  /**
   * Get activity logs with filtering and pagination
   */
  static async getActivityLogs({
    userId = null,
    userType = null,
    activityCategory = null,
    startDate = null,
    endDate = null,
    riskLevel = null,
    isSuspicious = null,
    limit = 100,
    offset = 0,
    includeTotal = false,
  }) {
    try {
      console.log("📋 getActivityLogs called with:", {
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

      // Build the base query
      let query = `
        SELECT 
          id,
          user_id,
          user_type,
          user_phone,
          user_role,
          activity_type,
          activity_category,
          action,
          resource_type,
          resource_id,
          ip_address,
          request_method,
          request_url,
          response_status,
          response_message,
          risk_level,
          is_suspicious,
          created_at
        FROM activity_logs
        WHERE 1=1
      `;

      const params = [];

      // Add filters conditionally
      if (userId) {
        query += " AND user_id = ?";
        params.push(dbService.uuidToBinary(userId));
      }

      if (userType) {
        query += " AND user_type = ?";
        params.push(userType);
      }

      if (activityCategory) {
        query += " AND activity_category = ?";
        params.push(activityCategory);
      }

      if (startDate) {
        query += " AND created_at >= ?";
        params.push(startDate);
      }

      if (endDate) {
        query += " AND created_at <= ?";
        params.push(endDate);
      }

      if (riskLevel) {
        query += " AND risk_level = ?";
        params.push(riskLevel);
      }

      if (isSuspicious !== null) {
        query += " AND is_suspicious = ?";
        params.push(isSuspicious ? 1 : 0); // Convert boolean to integer
      }

      // Add ordering and pagination
      query += " ORDER BY created_at DESC";

      // Ensure limit and offset are integers
      const limitInt = parseInt(limit) || 50;
      const offsetInt = parseInt(offset) || 0;

      query += " LIMIT " + limitInt + " OFFSET " + offsetInt;

      console.log("🔍 Final query:", query);
      console.log("🔍 Parameters:", params);

      const [rows] = await db.execute(query, params);

      console.log("✅ Query successful, got", rows.length, "rows");

      // Convert binary user_id to UUID string for each row
      const convertedRows = rows.map((row) => ({
        ...row,
        user_id: row.user_id ? dbService.binaryToUuid(row.user_id) : null,
      }));

      console.log("✅ Conversion successful");

      // If total count is requested, get it with a separate query
      if (includeTotal) {
        let countQuery =
          "SELECT COUNT(*) as total FROM activity_logs WHERE 1=1";
        const countParams = [];

        // Apply the same filters for count query
        if (userId) {
          countQuery += " AND user_id = ?";
          countParams.push(dbService.uuidToBinary(userId));
        }
        if (userType) {
          countQuery += " AND user_type = ?";
          countParams.push(userType);
        }
        if (activityCategory) {
          countQuery += " AND activity_category = ?";
          countParams.push(activityCategory);
        }
        if (startDate) {
          countQuery += " AND created_at >= ?";
          countParams.push(startDate);
        }
        if (endDate) {
          countQuery += " AND created_at <= ?";
          countParams.push(endDate);
        }
        if (riskLevel) {
          countQuery += " AND risk_level = ?";
          countParams.push(riskLevel);
        }
        if (isSuspicious !== null) {
          countQuery += " AND is_suspicious = ?";
          countParams.push(isSuspicious ? 1 : 0);
        }

        const [countRows] = await db.execute(countQuery, countParams);
        const total = countRows[0].total;

        return {
          data: convertedRows,
          total: total,
          page: Math.floor(offsetInt / limitInt) + 1,
          limit: limitInt,
          totalPages: Math.ceil(total / limitInt),
        };
      }

      return convertedRows;
    } catch (error) {
      console.error("❌ Error in getActivityLogs:", error);
      console.error("❌ Stack:", error.stack);
      throw error;
    }
  }

  /**
   * Get security summary statistics
   */
  static async getSecuritySummary(days = 7) {
    try {
      const query = `
        SELECT 
          activity_category,
          risk_level,
          COUNT(*) as count,
          COUNT(CASE WHEN is_suspicious = 1 THEN 1 END) as suspicious_count
        FROM activity_logs 
        WHERE created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
        GROUP BY activity_category, risk_level
        ORDER BY activity_category, risk_level
      `;

      const [rows] = await db.execute(query, [days]);
      return rows;
    } catch (error) {
      console.error("Error fetching security summary:", error);
      throw error;
    }
  }

  /**
   * Test the activity logging system
   */
  static async testLogging() {
    try {
      console.log("🧪 Testing activity logging system...");

      // Test basic logging
      await this.logSystem({
        action: "system_test",
        metadata: {
          test: true,
          timestamp: new Date().toISOString(),
          version: "1.0.0",
        },
      });

      // Test security logging
      await this.logSecurity({
        action: "security_test",
        securityFlags: ["test_flag"],
        metadata: {
          testType: "security_validation",
        },
      });

      // Test with fake request object
      const mockReq = {
        ip: "127.0.0.1",
        method: "POST",
        originalUrl: "/test/logging",
        get: () => "Test-User-Agent/1.0",
        body: { test: "data" },
      };

      await this.logActivity({
        userType: "system",
        activityType: "api_test",
        activityCategory: "system",
        action: "logging_system_test",
        req: mockReq,
        responseStatus: 200,
        responseMessage: "Test successful",
        metadata: {
          testCompleted: true,
        },
      });

      console.log("✅ Activity logging test completed successfully!");
      return true;
    } catch (error) {
      console.error("❌ Activity logging test failed:", error);
      return false;
    }
  }
}

module.exports = ActivityLogger;

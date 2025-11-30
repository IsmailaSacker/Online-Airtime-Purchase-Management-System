const ActivityLogger = require("../services/activityLogger");
const jwt = require("jsonwebtoken");
const {
  shouldSkipRoute,
  shouldLogGet,
  shouldLogAction,
  getActionConfig,
  filterSensitiveData,
} = require("../config/activityLogging");

// Cache to prevent duplicate entries within short time windows
const recentActivities = new Map();
const DUPLICATE_WINDOW = 5000; // 5 seconds

/**
 * Smart Activity Logging Middleware
 * Only logs meaningful user actions, not system operations
 */
const smartLogActivity = (options = {}) => {
  return async (req, res, next) => {
    const startTime = Date.now();
    const { method, originalUrl } = req;

    // Skip logging for certain routes and methods
    if (shouldSkipLogging(method, originalUrl)) {
      return next();
    }

    // Extract user information
    const userInfo = extractUserInfo(req);

    // Determine if this is a meaningful action
    const actionInfo = analyzeAction(method, originalUrl, userInfo);

    if (!actionInfo.shouldLog) {
      return next();
    }

    // Override response handling to capture results
    const originalJson = res.json;
    let responseData = null;

    res.json = function (data) {
      responseData = data;
      return originalJson.call(this, data);
    };

    // Log after response is sent
    const originalEnd = res.end;
    res.end = function (...args) {
      const endTime = Date.now();
      const responseTime = endTime - startTime;

      // Only log if action was meaningful AND successful AND not duplicate
      if (shouldLogResponse(res.statusCode, actionInfo, responseData)) {
        const activityKey = generateActivityKey(
          userInfo,
          actionInfo,
          originalUrl
        );

        if (!isDuplicateActivity(activityKey)) {
          // Mark this activity as recent
          markActivityAsRecent(activityKey);

          setImmediate(async () => {
            try {
              await ActivityLogger.logActivity({
                ...userInfo,
                ...actionInfo,
                req,
                responseStatus: res.statusCode,
                responseMessage: getResponseMessage(responseData, res),
                metadata: {
                  responseTime,
                  ...extractActionMetadata(
                    method,
                    originalUrl,
                    req.body,
                    responseData
                  ),
                  ...options.metadata,
                },
              });
            } catch (error) {
              console.error("Error in smart activity logging:", error);
            }
          });
        } else {
          // Skip duplicate activity
          console.log(`Skipping duplicate activity: ${activityKey}`);
        }
      }

      return originalEnd.apply(this, args);
    };

    next();
  };
};

/**
 * Determine if we should skip logging this request entirely
 */
function shouldSkipLogging(method, url) {
  // Use configuration-based skipping
  if (shouldSkipRoute(method, url)) {
    return true;
  }

  // Skip basic GET requests unless they're marked as important
  if (method === "GET") {
    // Skip pagination/list requests unless they have specific filters or are marked important
    if (
      url.match(/\/api\/(customers|packages|agents|logs)(\?.*)?$/) &&
      !hasSignificantFilters(url) &&
      !shouldLogGet(url)
    ) {
      return true;
    }

    // Skip test endpoints
    if (url.includes("/test")) {
      return true;
    }
  }

  return false;
}

/**
 * Check if URL has filters that indicate user-initiated search
 */
function hasSignificantFilters(url) {
  const significantParams = [
    "search",
    "filter",
    "status",
    "startDate",
    "endDate",
    "category",
  ];
  return significantParams.some((param) => url.includes(param + "="));
}

/**
 * Extract user information from request
 */
function extractUserInfo(req) {
  let userId = null;
  let userType = "anonymous";
  let userPhone = null;
  let userRole = null;

  // Use auth middleware data if available
  if (req.user && req.userType && req.userRole) {
    userId = req.user.id;
    userType = req.userType;
    userRole = req.userRole;
    userPhone = req.user.phone;
  } else {
    // Fallback to token decoding
    try {
      const token = req.header("Authorization")?.replace("Bearer ", "");
      if (token) {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        userId = decoded.id;
        userPhone = decoded.phone;

        if (decoded.is_admin) {
          userType = "admin";
          userRole = "admin";
        } else if (decoded.is_manager) {
          userType = "manager";
          userRole = "manager";
        } else if (decoded.is_agent) {
          userType = "agent";
          userRole = "agent";
        } else if (decoded.role === "customer") {
          userType = "customer";
          userRole = "customer";
        } else {
          userType = "staff";
          userRole = "staff";
        }
      }
    } catch (error) {
      // Keep as anonymous
    }
  }

  return { userId, userType, userPhone, userRole };
}

/**
 * Analyze the action to determine if it should be logged and how
 */
function analyzeAction(method, url, userInfo) {
  const { userType, userRole } = userInfo;

  // Authentication actions - ALWAYS log
  if (url.includes("/auth/")) {
    if (url.includes("/login")) {
      return {
        shouldLog: true,
        activityType: "authentication",
        activityCategory: "auth",
        action: "user_login_attempt",
        riskLevel: "medium",
        isSuspicious: false,
      };
    }
    if (url.includes("/logout")) {
      return {
        shouldLog: true,
        activityType: "authentication",
        activityCategory: "auth",
        action: "user_logout",
        riskLevel: "low",
        isSuspicious: false,
      };
    }
  }

  // Purchase actions - ALWAYS log
  if (url.includes("/purchase")) {
    return {
      shouldLog: true,
      activityType: "purchase",
      activityCategory: "purchase",
      action:
        method === "POST"
          ? "airtime_purchase_attempt"
          : "purchase_details_viewed",
      riskLevel: "medium",
      isSuspicious: false,
    };
  }

  // Admin actions - Log all modifications and important views
  if (url.includes("/admin/")) {
    if (method === "POST") {
      if (url.includes("/customers")) {
        return {
          shouldLog: true,
          activityType: "admin_action",
          activityCategory: "admin",
          action: "customer_created",
          riskLevel: "medium",
          isSuspicious: false,
        };
      }
      if (url.includes("/packages")) {
        return {
          shouldLog: true,
          activityType: "admin_action",
          activityCategory: "admin",
          action: "package_created",
          riskLevel: "medium",
          isSuspicious: false,
        };
      }
      if (url.includes("/allocate-time")) {
        return {
          shouldLog: true,
          activityType: "admin_action",
          activityCategory: "admin",
          action: "airtime_allocated",
          riskLevel: "high",
          isSuspicious: false,
        };
      }
    }

    if (method === "PUT") {
      return {
        shouldLog: true,
        activityType: "admin_action",
        activityCategory: "admin",
        action: `admin_updated_${getResourceFromUrl(url)}`,
        riskLevel: "medium",
        isSuspicious: false,
      };
    }

    if (method === "DELETE") {
      return {
        shouldLog: true,
        activityType: "admin_action",
        activityCategory: "admin",
        action: `admin_deleted_${getResourceFromUrl(url)}`,
        riskLevel: "high",
        isSuspicious: false,
      };
    }

    // Important GET requests (viewing sensitive data)
    if (method === "GET") {
      if (url.includes("/customers/") && !url.endsWith("/customers")) {
        return {
          shouldLog: true,
          activityType: "admin_action",
          activityCategory: "admin",
          action: "customer_details_viewed",
          riskLevel: "low",
          isSuspicious: false,
        };
      }
      if (url.includes("/export")) {
        return {
          shouldLog: true,
          activityType: "admin_action",
          activityCategory: "admin",
          action: "data_exported",
          riskLevel: "medium",
          isSuspicious: false,
        };
      }
    }
  }

  // Agent management actions
  if (url.includes("/agents")) {
    if (method === "POST") {
      return {
        shouldLog: true,
        activityType: "admin_action",
        activityCategory: "admin",
        action: "agent_created",
        riskLevel: "high",
        isSuspicious: false,
      };
    }
    if (method === "PUT" && url.includes("/status")) {
      return {
        shouldLog: true,
        activityType: "admin_action",
        activityCategory: "admin",
        action: "agent_status_changed",
        riskLevel: "high",
        isSuspicious: false,
      };
    }
    if (method === "GET" && url.includes("/activity")) {
      return {
        shouldLog: true,
        activityType: "admin_action",
        activityCategory: "admin",
        action: "agent_activity_viewed",
        riskLevel: "low",
        isSuspicious: false,
      };
    }
  }

  // Customer self-service actions
  if (userType === "customer") {
    if (method === "GET" && url.includes("/dashboard")) {
      return {
        shouldLog: true,
        activityType: "customer_action",
        activityCategory: "customer",
        action: "dashboard_accessed",
        riskLevel: "low",
        isSuspicious: false,
      };
    }
    if (method === "PUT" && url.includes("/profile")) {
      return {
        shouldLog: true,
        activityType: "customer_action",
        activityCategory: "customer",
        action: "profile_updated",
        riskLevel: "low",
        isSuspicious: false,
      };
    }
  }

  // Security-sensitive actions
  if (userType === "anonymous" && url.includes("/admin/")) {
    return {
      shouldLog: true,
      activityType: "security_event",
      activityCategory: "security",
      action: "unauthorized_admin_access_attempt",
      riskLevel: "critical",
      isSuspicious: true,
    };
  }

  // Default: don't log routine operations
  return {
    shouldLog: false,
  };
}

/**
 * Extract resource type from URL
 */
function getResourceFromUrl(url) {
  if (url.includes("/customers")) return "customer";
  if (url.includes("/packages")) return "package";
  if (url.includes("/agents")) return "agent";
  if (url.includes("/users")) return "user";
  return "resource";
}

/**
 * Determine if we should log based on response
 */
function shouldLogResponse(statusCode, actionInfo, responseData) {
  // Always log if action was marked as should log
  if (!actionInfo.shouldLog) return false;

  // Log successful actions (2xx)
  if (statusCode >= 200 && statusCode < 300) {
    return true;
  }

  // Log authentication failures (important for security)
  if (actionInfo.activityCategory === "auth" && statusCode >= 400) {
    return true;
  }

  // Log security events regardless of status
  if (actionInfo.activityCategory === "security") {
    return true;
  }

  // Log failed admin actions (for audit trail)
  if (actionInfo.activityCategory === "admin" && statusCode >= 400) {
    return true;
  }

  // Skip logging other 4xx/5xx errors for routine operations
  return false;
}

/**
 * Get meaningful response message
 */
function getResponseMessage(responseData, res) {
  if (responseData?.message) {
    return responseData.message;
  }

  if (res.statusCode >= 200 && res.statusCode < 300) {
    return "Operation completed successfully";
  }

  return res.statusMessage || "Operation completed";
}

/**
 * Extract meaningful metadata from the action
 */
function extractActionMetadata(method, url, requestBody, responseData) {
  const metadata = {};

  // For customer creation, capture customer details (without sensitive data)
  if (url.includes("/customers") && method === "POST" && requestBody) {
    metadata.customerPhone = requestBody.phone;
    metadata.customerName = requestBody.name;
  }

  // For package operations, capture package info
  if (url.includes("/packages") && requestBody) {
    metadata.packageName = requestBody.name;
    metadata.packagePrice = requestBody.price;
  }

  // For time allocation, capture allocation details
  if (url.includes("/allocate-time") && requestBody) {
    metadata.allocatedMinutes = requestBody.minutes;
    metadata.targetCustomer = requestBody.customerId;
  }

  // For purchases, capture purchase details
  if (url.includes("/purchase") && requestBody) {
    metadata.packageId = requestBody.packageId;
    metadata.amount = requestBody.amount;
  }

  // For agent operations
  if (url.includes("/agents")) {
    if (requestBody) {
      metadata.agentEmail = requestBody.email;
      metadata.agentName = requestBody.name;
      metadata.agentStatus = requestBody.status;
    }
  }

  // Add response success indicators
  if (responseData) {
    metadata.operationSuccess = responseData.success || false;
    if (responseData.id) {
      metadata.createdResourceId = responseData.id;
    }
  }

  return metadata;
}

/**
 * Log specific user actions manually (for use in controllers)
 */
const logUserAction = async (
  req,
  actionType,
  actionDescription,
  additionalMetadata = {}
) => {
  try {
    const userInfo = extractUserInfo(req);

    await ActivityLogger.logActivity({
      ...userInfo,
      activityType: actionType,
      activityCategory: determineCategory(actionType),
      action: actionDescription,
      req,
      riskLevel: determineRiskLevel(actionType),
      metadata: {
        manualLog: true,
        ...additionalMetadata,
      },
    });
  } catch (error) {
    console.error("Error in manual activity logging:", error);
  }
};

/**
 * Helper to determine category from action type
 */
function determineCategory(actionType) {
  if (actionType.includes("auth")) return "auth";
  if (actionType.includes("purchase")) return "purchase";
  if (actionType.includes("admin")) return "admin";
  if (actionType.includes("customer")) return "customer";
  if (actionType.includes("security")) return "security";
  return "system";
}

/**
 * Helper to determine risk level
 */
function determineRiskLevel(actionType) {
  if (actionType.includes("delete") || actionType.includes("critical"))
    return "high";
  if (actionType.includes("create") || actionType.includes("update"))
    return "medium";
  return "low";
}

// Helper functions for duplicate prevention
function generateActivityKey(userInfo, actionInfo, url) {
  const userId = userInfo.user_id || userInfo.customer_id || "anonymous";
  const action = actionInfo.action_type || "unknown";
  const target = actionInfo.target_type || "unknown";
  const targetId = actionInfo.target_id || "";

  // Create a unique key for this activity
  return `${userId}:${action}:${target}:${targetId}:${url}`;
}

function isDuplicateActivity(activityKey) {
  const now = Date.now();
  const recentActivity = recentActivities.get(activityKey);

  if (recentActivity && now - recentActivity < DUPLICATE_WINDOW) {
    return true;
  }

  return false;
}

function markActivityAsRecent(activityKey) {
  const now = Date.now();
  recentActivities.set(activityKey, now);

  // Clean up old entries to prevent memory leaks
  for (const [key, timestamp] of recentActivities.entries()) {
    if (now - timestamp > DUPLICATE_WINDOW) {
      recentActivities.delete(key);
    }
  }
}

module.exports = {
  smartLogActivity,
  logUserAction,
};

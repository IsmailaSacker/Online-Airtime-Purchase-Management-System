const ActivityLogger = require("../services/activityLogger");
const jwt = require("jsonwebtoken");

/**
 * Middleware to automatically log all API activities
 * This should be applied to all routes to ensure comprehensive logging
 */
const logActivity = (options = {}) => {
  return async (req, res, next) => {
    const startTime = Date.now();

    // Extract user information from JWT token
    let userId = null;
    let userType = "anonymous";
    let userPhone = null;
    let userRole = null;

    // Use user information from auth middleware if available
    if (req.user && req.userType && req.userRole) {
      userId = req.user.id;
      userType = req.userType;
      userRole = req.userRole;
      userPhone = req.user.phone;

      console.log("✅ Using auth middleware user data for activity logging:", {
        userId,
        userType,
        userRole,
        userPhone,
      });
    } else {
      // Fallback to direct token decoding
      try {
        const token = req.header("Authorization")?.replace("Bearer ", "");
        if (token) {
          const decoded = jwt.verify(token, process.env.JWT_SECRET);
          userId = decoded.id;
          userPhone = decoded.phone;

          // Determine user type and role based on decoded token flags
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

          console.log("🔐 Token decoded for activity logging:", {
            userId,
            userType,
            userRole,
            userPhone,
            decodedFlags: {
              is_admin: decoded.is_admin,
              is_manager: decoded.is_manager,
              is_agent: decoded.is_agent,
              role: decoded.role,
            },
          });
        }
      } catch (error) {
        // Invalid or expired token - keep as anonymous
        console.log(
          "⚠️ Token verification failed for activity logging:",
          error.message
        );
      }
    }

    // Determine activity category based on route
    const getActivityCategory = (url, method) => {
      if (url.includes("/auth/")) return "auth";
      if (url.includes("/purchase") || url.includes("/payment"))
        return "purchase";
      if (url.includes("/admin/")) return "admin";
      if (url.includes("/customer/")) return "customer";
      return "system";
    };

    // Determine activity type based on method and route
    const getActivityType = (url, method) => {
      if (url.includes("/login")) return "authentication";
      if (url.includes("/logout")) return "authentication";
      if (url.includes("/purchase")) return "purchase";
      if (url.includes("/allocate-time")) return "admin_action";
      if (url.includes("/customers")) return "customer_management";
      if (url.includes("/packages")) return "package_management";
      return "api_request";
    };

    // Determine action based on method and route
    const getAction = (url, method) => {
      const action = `${method.toLowerCase()}_${
        url.split("/").pop() || "root"
      }`;
      return action.replace(/[^a-zA-Z0-9_]/g, "_");
    };

    // Determine risk level
    const getRiskLevel = (url, method, userType) => {
      if (url.includes("/admin/") && method === "DELETE") return "high";
      if (url.includes("/admin/") && userType === "anonymous")
        return "critical";
      if (url.includes("/login") && method === "POST") return "medium";
      if (url.includes("/purchase")) return "medium";
      return "low";
    };

    // Check for suspicious activity
    const isSuspicious = (url, userType) => {
      if (url.includes("/admin/") && userType === "anonymous") return true;
      if (url.includes("/manager/") && !["admin", "manager"].includes(userRole))
        return true;
      return false;
    };

    const activityCategory = getActivityCategory(req.originalUrl, req.method);
    const activityType = getActivityType(req.originalUrl, req.method);
    const action = getAction(req.originalUrl, req.method);
    const riskLevel = getRiskLevel(req.originalUrl, req.method, userType);
    const suspicious = isSuspicious(req.originalUrl, userType);

    // Override response.json to capture response data
    const originalJson = res.json;
    let responseData = null;

    res.json = function (data) {
      responseData = data;
      return originalJson.call(this, data);
    };

    // Override response.end to log after response is sent
    const originalEnd = res.end;
    res.end = function (...args) {
      const endTime = Date.now();
      const responseTime = endTime - startTime;

      // Log the activity asynchronously to avoid blocking the response
      setImmediate(async () => {
        try {
          await ActivityLogger.logActivity({
            userId,
            userType,
            userPhone,
            userRole,
            activityType,
            activityCategory,
            action,
            req,
            responseStatus: res.statusCode,
            responseMessage: responseData?.message || res.statusMessage,
            riskLevel,
            isSuspicious: suspicious,
            metadata: {
              responseTime,
              contentLength: res.get("content-length"),
              ...options.metadata,
            },
          });
        } catch (error) {
          console.error("Error in activity logging middleware:", error);
        }
      });

      return originalEnd.apply(this, args);
    };

    next();
  };
};

/**
 * Middleware specifically for authentication events
 */
const logAuthActivity = (action, success = true) => {
  return async (req, res, next) => {
    try {
      const { phone, id } = req.body || req.user || {};

      await ActivityLogger.logAuth({
        userId: id,
        userType: req.userType || "customer",
        userPhone: phone,
        action,
        req,
        success,
        failureReason: success ? null : "Authentication failed",
      });
    } catch (error) {
      console.error("Error logging auth activity:", error);
    }

    next();
  };
};

/**
 * Middleware to detect and log suspicious activities
 */
const detectSuspiciousActivity = () => {
  // Rate limiting tracking
  const requestCounts = new Map();
  const suspiciousIPs = new Set();

  return async (req, res, next) => {
    const ip = req.ip || req.connection.remoteAddress;
    const now = Date.now();
    const windowMs = 60 * 1000; // 1 minute window
    const maxRequests = 100; // Max requests per minute

    // Clean old entries
    for (const [key, data] of requestCounts.entries()) {
      if (now - data.timestamp > windowMs) {
        requestCounts.delete(key);
      }
    }

    // Track current request
    const current = requestCounts.get(ip) || { count: 0, timestamp: now };
    current.count++;
    requestCounts.set(ip, current);

    // Check for rate limit violations
    if (current.count > maxRequests && !suspiciousIPs.has(ip)) {
      suspiciousIPs.add(ip);

      await ActivityLogger.logSecurity({
        action: "rate_limit_exceeded",
        req,
        securityFlags: ["rate_limiting", "potential_ddos"],
        metadata: {
          requestCount: current.count,
          timeWindow: windowMs,
          threshold: maxRequests,
        },
      });
    }

    // Check for suspicious patterns
    const suspiciousPatterns = [
      /admin.*delete/i,
      /\.\.\/|\.\.\\/, // Path traversal
      /<script|javascript:/i, // XSS attempts
      /union.*select/i, // SQL injection
      /exec\(|eval\(/i, // Code injection
    ];

    const url = req.originalUrl;
    const body = JSON.stringify(req.body || {});

    for (const pattern of suspiciousPatterns) {
      if (pattern.test(url) || pattern.test(body)) {
        await ActivityLogger.logSecurity({
          action: "suspicious_pattern_detected",
          req,
          securityFlags: ["pattern_matching", "potential_attack"],
          metadata: {
            pattern: pattern.toString(),
            matchedIn: pattern.test(url) ? "url" : "body",
          },
        });
        break;
      }
    }

    next();
  };
};

module.exports = {
  logActivity,
  logAuthActivity,
  detectSuspiciousActivity,
};

/**
 * Query Parameter Validation Utility
 * Validates and sanitizes pagination and filter parameters
 */

/**
 * Validate and clamp pagination parameters
 * @param {Object} query - Express query object
 * @returns {Object} Validated pagination parameters
 */
const validatePaginationParams = (query) => {
  const { page = 1, limit = 50 } = query;

  // Convert to numbers and apply bounds
  const validatedPage = Math.max(1, Math.min(1000, parseInt(page) || 1));
  const validatedLimit = Math.max(1, Math.min(1000, parseInt(limit) || 50));

  // Calculate offset from page and limit (page is 1-based)
  const validatedOffset = (validatedPage - 1) * validatedLimit;

  console.log(
    `🔍 Pagination calculation: page=${validatedPage}, limit=${validatedLimit}, offset=${validatedOffset}`
  );

  return {
    page: validatedPage,
    limit: validatedLimit,
    offset: validatedOffset,
  };
};

/**
 * Validate filter parameters for activity logs
 * @param {Object} query - Express query object
 * @returns {Object} Validated filter parameters
 */
const validateActivityLogFilters = (query) => {
  const {
    userType,
    activityCategory,
    riskLevel,
    isSuspicious,
    startDate,
    endDate,
    userId,
  } = query;

  const validUserTypes = [
    "admin",
    "manager",
    "agent",
    "staff",
    "customer",
    "anonymous",
  ];
  const validCategories = [
    "auth",
    "purchase",
    "admin",
    "customer",
    "system",
    "security",
  ];
  const validRiskLevels = ["low", "medium", "high", "critical"];

  // Validate userType
  const validatedUserType = validUserTypes.includes(userType) ? userType : null;

  // Validate activityCategory
  const validatedCategory = validCategories.includes(activityCategory)
    ? activityCategory
    : null;

  // Validate riskLevel
  const validatedRiskLevel = validRiskLevels.includes(riskLevel)
    ? riskLevel
    : null;

  // Validate isSuspicious (convert string to boolean or null)
  let validatedSuspicious = null;
  if (isSuspicious === "true") validatedSuspicious = true;
  else if (isSuspicious === "false") validatedSuspicious = false;

  // Validate dates (ISO format)
  let validatedStartDate = null;
  let validatedEndDate = null;

  if (startDate) {
    const start = new Date(startDate);
    if (!isNaN(start.getTime())) {
      validatedStartDate = start.toISOString();
    }
  }

  if (endDate) {
    const end = new Date(endDate);
    if (!isNaN(end.getTime())) {
      validatedEndDate = end.toISOString();
    }
  }

  // Validate userId (UUID format)
  let validatedUserId = null;
  if (userId) {
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (uuidRegex.test(userId)) {
      validatedUserId = userId;
    }
  }

  return {
    userType: validatedUserType,
    activityCategory: validatedCategory,
    riskLevel: validatedRiskLevel,
    isSuspicious: validatedSuspicious,
    startDate: validatedStartDate,
    endDate: validatedEndDate,
    userId: validatedUserId,
  };
};

/**
 * Validate filter parameters for agent management
 * @param {Object} query - Express query object
 * @returns {Object} Validated filter parameters
 */
const validateAgentFilters = (query) => {
  const { status, search } = query;

  const validStatuses = ["active", "suspended", "inactive", "deleted"];

  // Validate status
  const validatedStatus = validStatuses.includes(status) ? status : null;

  // Validate search (sanitize and limit length)
  let validatedSearch = null;
  if (search && typeof search === "string") {
    // Remove potentially dangerous characters and limit length
    const sanitized = search
      .replace(/[<>\"']/g, "") // Remove HTML/SQL injection chars
      .trim()
      .substring(0, 100); // Limit to 100 characters

    if (sanitized.length > 0) {
      validatedSearch = sanitized;
    }
  }

  return {
    status: validatedStatus,
    search: validatedSearch,
  };
};

/**
 * Create standardized validation middleware
 * @param {string} type - Type of validation ('activityLogs' or 'agents')
 * @returns {Function} Express middleware function
 */
const createValidationMiddleware = (type) => {
  return (req, res, next) => {
    try {
      // Always validate pagination
      const paginationParams = validatePaginationParams(req.query);

      // Validate type-specific filters
      let filterParams = {};
      if (type === "activityLogs") {
        filterParams = validateActivityLogFilters(req.query);
      } else if (type === "agents") {
        filterParams = validateAgentFilters(req.query);
      }

      // Attach validated params to request
      req.validatedQuery = {
        ...paginationParams,
        ...filterParams,
      };

      // Log validation results for debugging
      console.log(`📋 Query validation (${type}):`, {
        original: req.query,
        validated: req.validatedQuery,
      });

      next();
    } catch (error) {
      console.error("❌ Query validation error:", error);
      res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        error: error.message,
      });
    }
  };
};

module.exports = {
  validatePaginationParams,
  validateActivityLogFilters,
  validateAgentFilters,
  createValidationMiddleware,
};

// /server/middleware/auth.js

const jwt = require("jsonwebtoken");
const dbService = require("../services/dbService");

const verifyToken = (req, res, next) => {
  const token = req.header("Authorization")?.replace("Bearer ", "");

  if (!token) {
    return res
      .status(401)
      .json({ message: "Access denied. No token provided." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Debug: Log the decoded token to see what's inside
    console.log("JWT Token decoded:", {
      id: decoded.id,
      role: decoded.role,
      isAdmin: decoded.isAdmin,
      isManager: decoded.isManager,
      isAgent: decoded.isAgent,
    });

    // Attach decoded payload to the request
    req.user = decoded;

    // Ensure that the UUID is converted back to binary for efficient DB lookups later
    req.user.id_binary = dbService.uuidToBinary(decoded.id);

    // Determine and attach user type and role for activity logging
    if (decoded.is_admin) {
      req.userType = "admin";
      req.userRole = "admin";
    } else if (decoded.is_manager) {
      req.userType = "manager";
      req.userRole = "manager";
    } else if (decoded.is_agent) {
      req.userType = "agent";
      req.userRole = "agent";
    } else if (decoded.role === "customer") {
      req.userType = "customer";
      req.userRole = "customer";
    } else {
      req.userType = "staff";
      req.userRole = "staff";
    }

    next();
  } catch (ex) {
    // If token is invalid, expired, or malformed
    console.error("JWT verification failed:", ex.message);
    res.status(401).json({ message: "Invalid token." });
  }
};

const isAdmin = (req, res, next) => {
  if (!req.user?.isAdmin) {
    return res
      .status(403)
      .json({ message: "Access denied. Admin privileges required." });
  }
  next();
};

const isManager = (req, res, next) => {
  console.log("isManager check:", {
    isManager: req.user?.isManager || req.user?.is_manager,
    isAdmin: req.user?.isAdmin || req.user?.is_admin,
    role: req.user?.role,
    userType: req.userType,
  });

  // Check both camelCase and snake_case versions for compatibility
  const hasManagerAccess =
    req.user?.isManager ||
    req.user?.is_manager ||
    req.user?.isAdmin ||
    req.user?.is_admin ||
    req.userRole === "manager" ||
    req.userRole === "admin";

  if (!hasManagerAccess) {
    console.log("isManager DENIED - insufficient privileges");
    return res
      .status(403)
      .json({ message: "Access denied. Manager privileges required." });
  }

  console.log("isManager ALLOWED");
  next();
};

const isAgent = (req, res, next) => {
  console.log("isAgent check:", {
    isAgent: req.user?.isAgent,
    isManager: req.user?.isManager,
    isAdmin: req.user?.isAdmin,
    role: req.user?.role,
  });

  if (!req.user?.isAgent && !req.user?.isManager && !req.user?.isAdmin) {
    console.log("isAgent DENIED - insufficient privileges");
    return res
      .status(403)
      .json({ message: "Access denied. Agent privileges required." });
  }

  console.log("isAgent ALLOWED");
  next();
};

// Allow agents, managers, and admins (frontline support level)
const isFrontlineSupport = (req, res, next) => {
  console.log("isFrontlineSupport check:", {
    isAgent: req.user?.isAgent,
    isManager: req.user?.isManager,
    isAdmin: req.user?.isAdmin,
    role: req.user?.role,
  });

  if (!req.user?.isAgent && !req.user?.isManager && !req.user?.isAdmin) {
    console.log("isFrontlineSupport DENIED - insufficient privileges");
    return res
      .status(403)
      .json({ message: "Access denied. Support privileges required." });
  }

  console.log("isFrontlineSupport ALLOWED");
  next();
};

// Allow any authenticated staff member (includes Staff, Agent, Manager, Admin)
const isStaff = (req, res, next) => {
  // Debug: Log what we're checking
  console.log("isStaff check:", {
    hasId: !!req.user?.id,
    role: req.user?.role,
    isCustomer: req.user?.role === "customer",
  });

  // Check if user is authenticated and has admin access (not customer)
  // Staff users login through admin login, customers login through customer login
  if (!req.user?.id || req.user?.role === "customer") {
    console.log("isStaff DENIED - insufficient privileges");
    return res
      .status(403)
      .json({ message: "Access denied. Staff privileges required." });
  }

  console.log("isStaff ALLOWED");
  next();
};

// Read-only access for basic staff (Staff, Agent, Manager, Admin)
const hasReadOnlyAccess = (req, res, next) => {
  // Debug: Log what we're checking
  console.log("hasReadOnlyAccess check:", {
    hasId: !!req.user?.id,
    role: req.user?.role,
    isCustomer: req.user?.role === "customer",
  });

  // Any authenticated staff member can have read-only access (not customers)
  if (!req.user?.id || req.user?.role === "customer") {
    console.log("hasReadOnlyAccess DENIED - insufficient privileges");
    return res
      .status(403)
      .json({ message: "Access denied. Authentication required." });
  }

  console.log("hasReadOnlyAccess ALLOWED");
  next();
};

module.exports = {
  verifyToken,
  isAdmin,
  isManager,
  isAgent,
  isFrontlineSupport,
  isStaff,
  hasReadOnlyAccess,
};

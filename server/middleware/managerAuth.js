// /server/middleware/managerAuth.js

// This middleware MUST run AFTER auth.js, which populates req.user.

module.exports = (req, res, next) => {
  // 1. Ensure the user is a staff member (logged in via email)
  if (req.user.role !== "manager" && req.user.role !== "admin") {
    return res.status(403).json({
      message: "Access denied: Requires Manager or Admin privileges.",
    });
  }

  // 2. The JWT already includes the is_manager/is_admin flags for faster checking
  if (req.user.is_manager || req.user.is_admin) {
    next();
  } else {
    // Should not happen if token generation is correct, but acts as a safety check
    res
      .status(403)
      .json({ message: "Access denied: Insufficient privileges." });
  }
};

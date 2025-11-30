// /server/middleware/adminAuth.js

// This middleware MUST run AFTER auth.js.

module.exports = (req, res, next) => {
  // 1. Ensure the user is explicitly an Admin
  if (req.user.role !== "admin") {
    return res
      .status(403)
      .json({ message: "Access denied: Requires Admin privileges." });
  }

  // 2. Check the flag from the JWT payload
  if (req.user.is_admin === true) {
    next();
  } else {
    res
      .status(403)
      .json({ message: "Access denied: Insufficient privileges." });
  }
};

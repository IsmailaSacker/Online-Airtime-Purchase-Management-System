// // /server/routes/adminRoutes.js

// const express = require("express");
// const router = express.Router();
// const adminController = require("../controllers/adminController");
// const auth = require("../middleware/auth"); // Base JWT verification
// const managerAuth = require("../middleware/managerAuth"); // Manager or Admin check
// const adminAuth = require("../middleware/adminAuth"); // Admin-only check

// // --- USER (Staff/Admin) MANAGEMENT ---
// // Admin only: Create new staff accounts
// router.post("/user/create", auth, adminAuth, adminController.createUser);
// // Admin only: Delete staff accounts
// router.delete("/user/:userId", auth, adminAuth, adminController.deleteUser);

// // GET /api/admin/users - Retrieves all users (for StaffManagement.js)
// router.get(
//   "/users",
//   auth.verifyToken,
//   auth.isAdmin,
//   adminController.getAllUsers
// );

// // POST /api/admin/users/create - Creates a new user (for UserFormModal.js)
// router.post(
//   "/users/create",
//   auth.verifyToken,
//   auth.isAdmin,
//   adminController.createUser
// );

// // DELETE /api/admin/users/:userId - Deletes a user (for StaffManagement.js)
// router.delete(
//   "/users/:userId",
//   auth.verifyToken,
//   auth.isAdmin,
//   adminController.deleteUser
// );

// // --- CUSTOMER/DEVICE MANAGEMENT & MONITORING ---
// // Manager/Admin: View all customers and their device/time status
// router.get("/customers", auth, managerAuth, adminController.getAllCustomers);
// // Manager/Admin: Allocate time directly to a customer's device
// router.post("/allocate-time", auth, managerAuth, adminController.allocateTime);

// // --- PACKAGE MANAGEMENT (CRUD) ---
// // Manager/Admin: View all packages
// router.get("/packages", auth, managerAuth, adminController.getAllPackages);
// // Admin only: Create a new package
// router.post("/package", auth, adminAuth, adminController.createPackage);
// // Admin only: Update/Delete packages (Placeholder PUT/DELETE)
// // router.put('/package/:packageId', auth, adminAuth, adminController.updatePackage);
// // router.delete('/package/:packageId', auth, adminAuth, adminController.deletePackage);

// /server/routes/adminRoutes.js
// /server/routes/adminRoutes.js

const express = require("express");
const router = express.Router();
const adminController = require("../controllers/adminController");
// IMPORTANT: We assume auth.js exports an object with:
// .verifyToken, .isAdmin, and .isManager methods.
const auth = require("../middleware/auth");
// DO NOT import managerAuth or adminAuth separately if they are already in auth.js

// --- USER (Staff/Admin) MANAGEMENT ---
// GET /api/admin/users - Retrieves all staff users
router.get(
  "/users",
  auth.verifyToken,
  auth.isAdmin,
  adminController.getAllUsers
);

// POST /api/admin/users/create - Creates a new user
router.post(
  "/users/create",
  auth.verifyToken,
  auth.isAdmin,
  adminController.createUser
);

// PUT /api/admin/users/:userId - Updates an existing user
router.put(
  "/users/:userId",
  auth.verifyToken,
  auth.isAdmin,
  adminController.updateUser
);

// DELETE /api/admin/users/:userId - Deletes a user
router.delete(
  "/users/:userId",
  auth.verifyToken,
  auth.isAdmin,
  adminController.deleteUser
);

// --- STAFF DASHBOARD & BASIC ACCESS ---
// Test endpoint to verify agent permissions
router.get("/test-agent", auth.verifyToken, auth.isAgent, (req, res) => {
  res.json({ message: "Agent access working!", user: req.user });
});

// All Staff: Basic dashboard stats (read-only)
router.get(
  "/dashboard/stats",
  auth.verifyToken,
  auth.hasReadOnlyAccess,
  adminController.getDashboardStats
);

// All Staff: View their own profile
router.get(
  "/profile",
  auth.verifyToken,
  auth.isStaff,
  adminController.getUserProfile
);

// --- CUSTOMER/DEVICE MANAGEMENT & MONITORING ---
// Agent/Manager/Admin: View all customers (Frontline support)
router.get(
  "/customers",
  auth.verifyToken,
  auth.isFrontlineSupport,
  adminController.getAllCustomers
);
// Admin only: Delete customer account for suspicious activity
router.delete(
  "/customers/:customerId",
  auth.verifyToken,
  auth.isAdmin,
  adminController.deleteCustomer
);
// Admin only: Suspend/reactivate customer account for security management
router.patch(
  "/customers/:customerId/suspend",
  auth.verifyToken,
  auth.isAdmin,
  adminController.suspendCustomer
);
// Agent/Manager/Admin: Allocate time directly (frontline support for customer assistance)
router.post(
  "/allocate-time",
  auth.verifyToken,
  auth.isFrontlineSupport,
  adminController.allocateTime
);

// Agent/Manager/Admin: Get customer usage history (frontline support)
router.get(
  "/customers/:customerId/history",
  auth.verifyToken,
  auth.isFrontlineSupport,
  adminController.getCustomerHistory
);

// Agent/Manager/Admin: Get customer usage statistics (frontline support)
router.get(
  "/customers/:customerId/usage-stats",
  auth.verifyToken,
  auth.isFrontlineSupport,
  adminController.getCustomerUsageStats
);

// Debug endpoint to check payment history data
router.get(
  "/debug/payment-history",
  auth.verifyToken,
  auth.isAdmin,
  adminController.debugPaymentHistory
);

// Debug endpoint to create test purchase history
router.post(
  "/debug/create-test-history",
  auth.verifyToken,
  auth.isAdmin,
  adminController.createTestHistory
);

// --- PACKAGE MANAGEMENT (CRUD) ---
// Manager/Admin: View all packages (agents excluded)
router.get(
  "/packages",
  auth.verifyToken,
  auth.isManager,
  adminController.getAllPackages
);
// Admin only: Create a new package
router.post(
  "/packages",
  auth.verifyToken,
  auth.isAdmin,
  adminController.createPackage
);
// Admin only: Update a package
router.put(
  "/packages/:packageId",
  auth.verifyToken,
  auth.isAdmin,
  adminController.updatePackage
);
// Admin only: Delete a package
router.delete(
  "/packages/:packageId",
  auth.verifyToken,
  auth.isAdmin,
  adminController.deletePackage
);

// --- ANALYTICS & REPORTING ROUTES ---
// Manager/Admin: Analytics dashboard overview
router.get(
  "/analytics/dashboard",
  auth.verifyToken,
  auth.isManager,
  adminController.getAnalyticsDashboard
);

// Manager/Admin: Real-time metrics
router.get(
  "/analytics/realtime-metrics",
  auth.verifyToken,
  auth.isManager,
  adminController.getRealtimeMetrics
);

// Manager/Admin: Package performance analytics
router.get(
  "/analytics/packages",
  auth.verifyToken,
  auth.isManager,
  adminController.getPackageAnalytics
);

// Admin only: Update real-time metrics (for system integration)
router.post(
  "/analytics/realtime-metrics",
  auth.verifyToken,
  auth.isAdmin,
  adminController.updateRealtimeMetric
);

// All authenticated users: Session tracking for analytics
router.post(
  "/analytics/track-session",
  auth.verifyToken,
  adminController.trackSession
);

module.exports = router;

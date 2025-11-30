// /server/routes/authRoutes.js

const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");

// --- CUSTOMER (Phone) ROUTES ---
// Public endpoint for customers to sign up
router.post("/customer/register", authController.registerCustomer);

// Public endpoint for customers to log in (Triggers MAC capture and session start)
router.post("/customer/login", authController.loginCustomer);

// --- USER/STAFF (Email) ROUTES ---
// Public endpoint for staff/admins to log in (No MAC/session logic)
router.post("/user/login", authController.loginUser);

// NOTE: We will NOT expose a public 'user/register' endpoint.
// Staff/Admin creation should be an ADMIN-ONLY function via the /api/admin route.

// --- SESSION MANAGEMENT ---
// router.post('/logout', auth, authController.logout); // To be implemented later

module.exports = router;

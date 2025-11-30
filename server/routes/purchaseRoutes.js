const express = require("express");
const router = express.Router();
const purchaseController = require("../controllers/purchaseController");
const auth = require("../middleware/auth"); // Base JWT verification

// --- CUSTOMER-FACING PURCHASE ROUTES ---

// 1. Initiate a new purchase request
router.post("/initiate", auth.verifyToken, purchaseController.initiatePurchase);

// 2. Complete a purchase (after payment confirmation)
router.post(
  "/webhook/payment-success",
  purchaseController.handlePaymentWebhook
);

// 3. Get purchase history for customer
router.get("/history", auth.verifyToken, purchaseController.getPurchaseHistory);

// Public endpoint to get the list of active packages
router.get("/packages", purchaseController.getPublicPackages);

module.exports = router;

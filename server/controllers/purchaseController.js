// /server/controllers/purchaseController.js

const dbService = require("../services/dbService");
const routerController = require("../services/routerController");
const pool = require("../config/db"); // For webhook transaction management
const { logUserAction } = require("../middleware/smartActivityLogger");

// --- Helper Function to Generate Random Numeric TX ID (15 digits) ---
const generateRandomTxId = () => {
  // Generates a string of 15 random digits
  return Math.random().toString().replace("0.", "").substring(0, 15);
};

// --- 1. Initiate Purchase ---
/**
 * Handles the initiation of a purchase request from the frontend.
 * Endpoint: POST /api/purchase/initiate (Protected by auth)
 */
exports.initiatePurchase = async (req, res) => {
  // The customer ID is retrieved from the JWT token, which is set by the 'auth' middleware
  const customerId = req.user.id;
  const customerIdBinary = req.user.id_binary;
  const { packageId, deviceId } = req.body;

  // Check if customer is suspended
  try {
    const customer = await dbService.getCustomerById(customerId);
    if (customer && customer.is_suspended) {
      return res.status(403).json({
        message:
          "Your account has been suspended. You cannot make purchases until your account is reactivated. Please contact support.",
      });
    }
  } catch (error) {
    console.error("Error checking customer suspension status:", error);
    return res.status(500).json({ message: "Server error" });
  }

  console.log("Initiating purchase:", {
    customerId,
    deviceId,
    packageId,
    customerIdBinary: customerIdBinary
      ? customerIdBinary.toString("hex")
      : null,
    body: req.body,
    user: req.user,
  });

  // --- Core Logic ---
  try {
    console.log("Request body:", req.body);
    console.log("User info:", {
      customerId,
      customerIdBinary: customerIdBinary
        ? customerIdBinary.toString("hex")
        : null,
    });

    // 1. Validate package ID
    if (!packageId || !dbService.sanitizeUuid(packageId)) {
      console.error("Invalid package UUID format:", packageId);
      return res.status(400).json({ message: "Invalid package ID format" });
    }

    // Look up the package details from the database
    const selectedPackage = await dbService.getPackageById(packageId);
    if (!selectedPackage) {
      console.error("Package not found or inactive:", packageId);
      return res
        .status(400)
        .json({ message: "Invalid or inactive package ID." });
    }

    // 2. Validate device ID
    if (!deviceId || !dbService.sanitizeUuid(deviceId)) {
      console.error("Invalid device UUID format:", deviceId);
      return res.status(400).json({ message: "Invalid device ID format" });
    }

    // Convert device ID to binary
    const deviceIdBinary = dbService.uuidToBinary(deviceId);
    if (!deviceIdBinary) {
      console.error("Failed to convert device ID to binary:", deviceId);
      return res.status(500).json({ message: "Internal server error" });
    }

    // Find the device
    const device = await dbService.getDeviceById(deviceIdBinary);
    if (!device) {
      console.error("Device not found:", {
        deviceId,
        binaryId: deviceIdBinary.toString("hex"),
      });
      return res.status(404).json({ message: "Device not found." });
    }

    // Verify device ownership - compare the UUID strings
    if (device.customer_id !== customerId) {
      console.error("Device ownership mismatch:", {
        deviceId,
        customerId,
        deviceCustomerId: device.customer_id,
      });
      return res.status(403).json({ message: "Unauthorized device access." });
    }

    // 3. Generate transaction ID and create purchase
    const transactionId = generateRandomTxId();

    console.log("Creating purchase with details:", {
      customerIdHex: customerIdBinary.toString("hex"),
      packageId,
      price: selectedPackage.price,
      seconds: selectedPackage.time_seconds,
      transactionId,
    });

    // 4. Create PENDING purchase record
    await dbService.createPendingPurchase(
      customerIdBinary, // Already in binary format from auth middleware
      packageId, // UUID string
      selectedPackage.price,
      selectedPackage.time_seconds,
      transactionId
    );

    // 5. SIMULATE CALL TO PAYMENT GATEWAY
    console.log(
      `[Payment] Initiating payment for Customer ${customerId}, Package ID ${packageId}. Generated Numeric Tx ID: ${transactionId}`
    );

    // SIMULATION RESPONSE: Send back the transaction ID for the webhook test
    res.json({
      message: "Payment process initiated. Redirecting to payment portal.",
      transactionId: transactionId,
      simulatedRedirect: `http://yourapp.com/payment-portal?tx=${transactionId}`,
    });
  } catch (error) {
    console.error("Purchase initiation error:", error);
    res
      .status(500)
      .json({ message: "Could not initiate purchase transaction." });
  }
};

// --- 2. Handle Payment Webhook ---
/**
 * Handles the server-to-server callback from the payment processor.
 * This function is critical for crediting the customer's device.
 * Endpoint: POST /api/purchase/webhook/payment-success (Public)
 */
exports.handlePaymentWebhook = async (req, res) => {
  console.log("[Webhook] Received payment confirmation:", req.body);

  // Extract and validate parameters
  const { deviceId, purchaseId, transactionId } = req.body;
  const txnId = (purchaseId || transactionId || "").toString().trim();

  if (!txnId || !deviceId) {
    console.error("[Webhook] Missing required parameters:", req.body);
    return res.status(400).json({ error: "Missing required parameters" });
  }

  // Log incoming webhook data
  console.log("[Webhook] Processing webhook with data:", {
    deviceId,
    purchaseId,
    transactionId,
    txnId,
    body: req.body,
  });

  // Validate UUID format
  const sanitizedDeviceId = dbService.sanitizeUuid(deviceId);
  if (!sanitizedDeviceId) {
    console.error("[Webhook] Invalid device UUID format:", deviceId);
    return res.status(400).json({ error: "Invalid device ID format" });
  }

  // Ensure payment_history table exists
  await dbService.ensurePaymentTables();

  const connection = await dbService.pool.getConnection();

  try {
    await connection.beginTransaction();

    // 1. Process the device first
    console.log("Processing webhook with deviceId:", deviceId);
    const deviceIdBinary = dbService.uuidToBinary(deviceId);
    if (!deviceIdBinary) {
      throw new Error("Invalid device ID format");
    }

    // Verify the device exists - try both string and binary formats
    let devices;
    try {
      // Log the deviceId and its binary form
      console.log("Device lookup attempt:", {
        originalId: deviceId,
        binaryForm: deviceIdBinary ? deviceIdBinary.toString("hex") : null,
      });

      // Try to find device using UUID_TO_BIN for proper binary conversion
      [devices] = await connection.query(
        "SELECT HEX(id) as hex_id, HEX(customer_id) as hex_customer_id, customer_id, mac_address, initial_time_seconds, time_consumed_seconds, status FROM devices WHERE id = UUID_TO_BIN(?)",
        [deviceId]
      );

      // If not found with standard UUID_TO_BIN, try with reordered format
      if (!devices.length) {
        [devices] = await connection.query(
          "SELECT HEX(id) as hex_id, HEX(customer_id) as hex_customer_id, customer_id, mac_address, initial_time_seconds, time_consumed_seconds, status FROM devices WHERE id = UUID_TO_BIN(?, 1)",
          [deviceId]
        );
      }

      // Log what we found
      console.log("Device lookup results:", {
        found: devices.length > 0,
        deviceInfo: devices[0]
          ? {
              hex_id: devices[0].hex_id,
              hex_customer_id: devices[0].hex_customer_id,
            }
          : null,
      });
    } catch (error) {
      console.error("Device lookup error:", error);
      throw new Error(`Error looking up device: ${error.message}`);
    }

    if (!devices.length) {
      throw new Error(`Device not found with ID ${deviceId}`);
    }

    const device = devices[0];
    console.log("Found device:", device);

    // 2. Look up the PENDING purchase record - case insensitive comparison
    const [rows] = await connection.query(
      'SELECT HEX(id) as hex_id, id, transaction_id, customer_id, package_id, price_paid, time_allocated_seconds, status, created_at FROM purchases WHERE LOWER(transaction_id) = LOWER(?) AND status = "PENDING"',
      [txnId]
    );

    console.log("Purchase lookup results:", {
      transactionId: txnId,
      searchQuery: `LOWER(${txnId})`,
      found: rows.length > 0,
      purchaseInfo: rows[0]
        ? {
            hex_id: rows[0].hex_id,
            status: rows[0].status,
            time_allocated_seconds: rows[0].time_allocated_seconds,
            rawTransactionId: rows[0].transaction_id,
          }
        : null,
    });

    if (!rows.length) {
      await connection.rollback();
      // Important: Respond with 200 even if not found/already completed to avoid webhook retries
      return res
        .status(200)
        .send("Transaction not found or already processed.");
    }

    const purchase = rows[0];
    const secondsToCredit = purchase.time_allocated_seconds;

    // 3. Update device time allocation only (don't auto-activate)
    await connection.query(
      `UPDATE devices 
       SET initial_time_seconds = COALESCE(initial_time_seconds, 0) + ?,
           time_consumed_seconds = COALESCE(time_consumed_seconds, 0)
       WHERE id = UUID_TO_BIN(?)`,
      [secondsToCredit, deviceId]
    );

    // 4. Mark purchase as completed
    await connection.query(
      "UPDATE purchases SET status = 'COMPLETED', completed_at = NOW() WHERE transaction_id = ? AND status = 'PENDING'",
      [transactionId]
    );

    // 5. Record the transaction
    await connection.query(
      `INSERT INTO payment_history 
       (device_id, customer_id, amount, time_seconds, transaction_id) 
       VALUES (UUID_TO_BIN(?), ?, ?, ?, ?)`,
      [
        deviceId, // Convert device UUID string to binary
        device.customer_id, // Use the device's customer_id (already in binary from SELECT)
        purchase.price_paid || 0, // Ensure not undefined
        secondsToCredit || 0, // Ensure not undefined
        transactionId,
      ]
    );

    // 6. Commit the transaction
    await connection.commit();
    console.log(
      `[Webhook] Success: Device ${deviceId} credited with ${secondsToCredit}s.`
    );

    // 7. Log successful purchase completion
    await logUserAction(
      {
        user: { id: dbService.binaryToUuid(device.customer_id) },
        ip: req.ip,
        get: () => req.get("User-Agent") || "Unknown",
      },
      "purchase_completed",
      "airtime_purchase_successful",
      {
        transactionId,
        packageName: purchase.package_name,
        amountPaid: purchase.price_paid,
        timeCredited: secondsToCredit,
        deviceId,
        paymentMethod: "webhook",
        creditedHours: (secondsToCredit / 3600).toFixed(2),
      }
    );

    return res.status(200).json({
      success: true,
      message: "Payment processed and time credited successfully",
      data: {
        deviceId,
        secondsCredited: secondsToCredit,
        transactionId,
      },
    });
  } catch (error) {
    console.error("Webhook processing error:", error);
    if (connection) {
      await connection.rollback();
    }
    return res.status(500).json({
      success: false,
      error: error.message || "Internal server error during processing.",
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * Endpoint: GET /api/purchase/packages
 * Publicly retrieves all active packages for the customer portal.
 */
exports.getPublicPackages = async (req, res) => {
  try {
    console.log("🔍 Fetching public packages...");
    const packages = await dbService.getOnlyActivePackages();
    console.log("📦 Found packages:", packages);
    res.json(packages);
  } catch (error) {
    console.error("❌ Error fetching public packages:", error);
    res.status(500).json({ message: "Failed to retrieve available packages." });
  }
};

/**
 * Endpoint: GET /api/purchase/history
 * Get purchase history for the authenticated customer
 */
exports.getPurchaseHistory = async (req, res) => {
  const customerId = req.user.id;
  const customerIdBinary = req.user.id_binary;

  try {
    console.log("Getting purchase history for customer:", customerId);

    // Get purchase history from database
    // purchases.customer_id is varchar(50), packages.id is binary(16)
    const [rows] = await dbService.pool.query(
      `
      SELECT 
        p.transaction_id,
        pkg.name as package_name,
        p.price_paid,
        p.time_allocated_seconds,
        p.status,
        p.created_at,
        p.completed_at
      FROM purchases p
      JOIN packages pkg ON p.package_id = pkg.id
      WHERE p.customer_id = ?
      ORDER BY p.created_at DESC
      LIMIT 50
    `,
      [customerId] // Use UUID string for varchar(50) column
    );

    console.log(`Found ${rows.length} purchases for customer ${customerId}`);
    res.json(rows);
  } catch (error) {
    console.error("Error fetching purchase history:", error);
    res.status(500).json({ message: "Failed to retrieve purchase history." });
  }
};

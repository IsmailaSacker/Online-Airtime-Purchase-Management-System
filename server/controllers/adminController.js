// /server/controllers/adminController.js

const dbService = require("../services/dbService");
const db = require("../config/db"); // MySQL pool for analytics queries
const bcrypt = require("bcrypt");
const saltRounds = 10; // Standard salt rounds for bcrypt
const ActivityLogger = require("../services/activityLogger");
const { logUserAction } = require("../middleware/smartActivityLogger");

// --- USER (Staff/Admin) MANAGEMENT ---

/**
 * Retrieves all staff and admin users for the admin dashboard.
 * Endpoint: GET /api/admin/users
 */
const getAllUsers = async (req, res) => {
  try {
    const users = await dbService.getAllUsers(); // Needs corresponding dbService function
    res.json(users);
  } catch (error) {
    console.error("Error fetching users (Admin):", error);
    res.status(500).json({ message: "Failed to retrieve user data." });
  }
};

/**
 * Endpoint: POST /api/admin/user/create
 * Creates a new Manager or Admin account. (Admin-only function)
 */
// exports.createUser = async (req, res) => {
//   const { email, password, isManager, isAdmin } = req.body;

//   if (!email || !password) {
//     return res
//       .status(400)
//       .json({ message: "Email and password are required." });
//   }

//   try {
//     const passwordHash = await bcrypt.hash(password, 10);

//     // Uses dbService.createNewUser
//     const userId = await dbService.createNewUser(
//       email,
//       passwordHash,
//       isManager || false,
//       isAdmin || false
//     );

//     res.status(201).json({
//       message: `User account created successfully.`,
//       userId: dbService.binaryToUuid(userId),
//     });
//   } catch (error) {
//     if (error.code === "ER_DUP_ENTRY") {
//       return res.status(409).json({ message: "Email already registered." });
//     }
//     console.error("Error creating user:", error);
//     res.status(500).json({ message: "Failed to create user account." });
//   }
// };

/**
 * Endpoint: POST /api/admin/users/create
 * Creates a new staff/admin user.
 */
const createUser = async (req, res) => {
  const { fullname, email, password, is_manager, is_admin, is_agent } =
    req.body;

  if (!fullname || !email || !password) {
    return res
      .status(400)
      .json({ message: "Full name, email, and password are required." });
  }

  try {
    // Check if user already exists
    const existingUser = await dbService.getUserByEmail(email);
    if (existingUser) {
      return res
        .status(409)
        .json({ message: "User with this email already exists." });
    }

    // Hash the password
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Convert booleans to MySQL-friendly integers (1 or 0)
    const isManagerInt = is_manager ? 1 : 0;
    const isAdminInt = is_admin ? 1 : 0;
    const isAgentInt = is_agent ? 1 : 0;

    // Validate role logic - users should have only one primary role
    const roleCount = isManagerInt + isAdminInt + isAgentInt;
    if (roleCount > 1) {
      return res.status(400).json({
        message:
          "User can have only one primary role (Agent, Manager, or Admin).",
      });
    }

    await dbService.createNewUser(
      fullname,
      email,
      passwordHash,
      isManagerInt,
      isAdminInt,
      isAgentInt
    );

    // Success response
    res.status(201).json({ message: "Staff account created successfully." });
  } catch (error) {
    console.error("Staff user creation error:", error);
    res.status(500).json({ message: "Failed to create staff account." });
  }
};

/**
 * Endpoint: DELETE /api/admin/users/:userId
 * Deletes a staff/admin user.
 */
const deleteUser = async (req, res) => {
  const { userId } = req.params;

  try {
    // Convert UUID string to binary format for the database query
    const userIdBinary = dbService.uuidToBinary(userId);

    if (!userIdBinary) {
      return res.status(400).json({ message: "Invalid user ID format." });
    }

    const success = await dbService.deleteUser(userIdBinary);

    if (success) {
      res.json({ message: "Staff account deleted successfully." });
    } else {
      res.status(404).json({ message: "Staff account not found." });
    }
  } catch (error) {
    console.error("Staff user deletion error:", error);
    res.status(500).json({ message: "Failed to delete staff account." });
  }
};

/**
 * Endpoint: DELETE /api/admin/user/:userId
 * Deletes a staff account. (Admin-only function)
 */
// exports.deleteUser = async (req, res) => {
//   try {
//     const { userId } = req.params;
//     const userIdBinary = dbService.uuidToBinary(userId);

//     // NOTE: This function needs to be added to dbService.js
//     await dbService.deleteUser(userIdBinary);

//     res.json({ message: `User ${userId} deleted successfully.` });
//   } catch (error) {
//     console.error("Error deleting user:", error);
//     res.status(500).json({ message: "Failed to delete user." });
//   }
// };

// --- CUSTOMER/DEVICE MANAGEMENT & MONITORING ---

/**
 * Endpoint: GET /api/admin/customers
 * Retrieves a list of all customers and their primary device/time accounts. (Manager/Admin function)
 */
const getAllCustomers = async (req, res) => {
  try {
    // NOTE: This complex JOIN function needs to be added to dbService.js
    const customers = await dbService.getAllCustomersWithDeviceStatus();

    // Log customer data access
    await logUserAction(req, "admin_action", "customer_list_accessed", {
      customerCount: customers.length,
      accessType: "bulk_view",
      sensitiveData: true,
    });

    res.json(customers);
  } catch (error) {
    console.error("Error fetching customers:", error);
    res.status(500).json({ message: "Failed to retrieve customer data." });
  }
};

/**
 * Endpoint: POST /api/admin/allocate-time
 * Allocates a specific amount of time to a customer's primary device. (Manager/Admin function)
 */
const allocateTime = async (req, res) => {
  const { customerId, seconds } = req.body;

  console.log("allocateTime received:", {
    customerId,
    seconds,
    secondsType: typeof seconds,
    body: req.body,
  });

  if (!customerId || !seconds || seconds <= 0) {
    console.log("Validation failed:", {
      customerId: !!customerId,
      seconds,
      valid: seconds > 0,
    });
    return res.status(400).json({
      message: "Customer ID and positive time in seconds are required.",
    });
  }

  try {
    const customerIdBinary = dbService.uuidToBinary(customerId);

    // Check if customer is suspended first
    const customer = await dbService.getCustomerById(customerIdBinary);

    if (!customer) {
      return res.status(404).json({ message: "Customer not found." });
    }

    if (customer.is_suspended === 1 || customer.is_suspended === true) {
      console.log(
        "❌ Attempted time allocation to suspended customer:",
        customerId
      );
      return res.status(403).json({
        message:
          "Cannot allocate time to suspended customer. Please reactivate the account first.",
        customerStatus: "suspended",
      });
    }

    // NOTE: We need a function to find the primary device linked to the customer.
    const device = await dbService.getPrimaryDeviceByCustomerId(
      customerIdBinary
    );

    if (!device) {
      return res
        .status(404)
        .json({ message: "No primary device found for this customer." });
    }

    // Reuse the creditDeviceTime logic
    await dbService.creditDeviceTime(
      dbService.uuidToBinary(device.id),
      seconds
    );

    // Optional: Trigger router controller to grant access if status changed from EXHAUSTED
    // We will skip the grantAccess call here for simplicity, relying on the user to re-login.

    // Log successful time allocation
    await ActivityLogger.logAdmin({
      userId: req.user?.id,
      userType: req.userType || "admin",
      userPhone: req.user?.phone,
      userRole: req.userRole,
      action: "time_allocated",
      resourceType: "customer",
      resourceId: customerId,
      req,
      metadata: {
        seconds,
        hours: (seconds / 3600).toFixed(2),
        deviceId: device.id,
        previousTime:
          device.initial_time_seconds - device.time_consumed_seconds,
      },
    });

    res.json({
      message: `${seconds} seconds allocated successfully to customer ${customerId}. Device ID: ${device.id}`,
    });
  } catch (error) {
    console.error("Error allocating time:", error);

    // Log failed time allocation
    await ActivityLogger.logAdmin({
      userId: req.user?.id,
      userType: req.userType || "admin",
      userPhone: req.user?.phone,
      userRole: req.userRole,
      action: "time_allocation_failed",
      resourceType: "customer",
      resourceId: customerId,
      req,
      metadata: {
        seconds,
        error: error.message,
      },
    });

    res.status(500).json({ message: "Failed to allocate time." });
  }
};

/**
 * Endpoint: DELETE /api/admin/customers/:customerId
 * Deletes a customer account (Admin-only for suspicious accounts)
 */
const deleteCustomer = async (req, res) => {
  console.log("🗑️ Delete customer request received:", {
    customerId: req.params.customerId,
    reason: req.body.reason,
    user: req.user?.email,
  });

  const { customerId } = req.params;
  const { reason } = req.body; // Optional reason for deletion

  if (!customerId) {
    console.log("❌ Customer ID missing");
    return res.status(400).json({ message: "Customer ID is required." });
  }

  try {
    // Validate UUID format
    if (!dbService.sanitizeUuid(customerId)) {
      console.log("❌ Invalid UUID format:", customerId);
      return res.status(400).json({ message: "Invalid customer ID format." });
    }

    console.log("✅ UUID validation passed:", customerId);

    // Log the deletion attempt first (before actual deletion)
    logUserAction(req, "admin_action", "customer_deletion_attempt", {
      reason: reason || "Suspicious activity",
      deletedBy: req.user?.email || "Unknown admin",
      customerId: customerId,
    }).catch((logError) =>
      console.error("❌ Failed to log deletion attempt:", logError)
    );

    // Perform the deletion
    console.log("🔄 Attempting to delete customer:", customerId);
    const success = await dbService.deleteCustomer(customerId);
    console.log("✅ Delete operation result:", success);

    if (success) {
      // Log successful deletion
      logUserAction(req, "admin_action", "customer_deleted", {
        reason: reason || "Suspicious activity",
        deletedBy: req.user?.email || "Unknown admin",
        customerId: customerId,
        cascadeDelete: true,
      }).catch((logError) =>
        console.error("❌ Failed to log successful deletion:", logError)
      );

      res.json({
        success: true,
        message:
          "Customer account and all associated data deleted successfully.",
        deletedCustomerId: customerId,
        reason: reason || "Suspicious activity",
      });
    } else {
      // Log failed deletion
      logUserAction(req, "admin_action", "customer_deletion_failed", {
        reason: reason || "Suspicious activity",
        error: "Customer not found",
        customerId: customerId,
      }).catch((logError) =>
        console.error("❌ Failed to log failed deletion:", logError)
      );

      res.status(404).json({
        success: false,
        message: "Customer not found.",
      });
    }
  } catch (error) {
    console.error("❌ Customer deletion error:", error);
    console.error("❌ Stack trace:", error.stack);

    // Log error in deletion
    logUserAction(req, "admin_action", "customer_deletion_error", {
      reason: reason || "Suspicious activity",
      error: error.message,
      customerId: customerId,
    }).catch((logError) =>
      console.error("❌ Failed to log deletion error:", logError)
    );

    res.status(500).json({
      success: false,
      message: "Failed to delete customer account.",
      error: error.message,
    });
  }
};

/**
 * Endpoint: PATCH /api/admin/customers/:customerId/suspend
 * Suspend or reactivate a customer account (Admin-only for security management)
 */
const suspendCustomer = async (req, res) => {
  console.log("🚫 Suspend customer request received:", {
    customerId: req.params.customerId,
    action: req.body.suspend ? "suspend" : "reactivate",
    reason: req.body.reason,
    user: req.user?.email,
  });

  const { customerId } = req.params;
  const { suspend = true, reason } = req.body; // Default to suspend

  if (!customerId) {
    console.log("❌ Customer ID missing");
    return res.status(400).json({ message: "Customer ID is required." });
  }

  try {
    // Validate UUID format
    if (!dbService.sanitizeUuid(customerId)) {
      console.log("❌ Invalid UUID format:", customerId);
      return res.status(400).json({ message: "Invalid customer ID format." });
    }

    console.log("✅ UUID validation passed:", customerId);

    // Log the suspension/reactivation attempt
    const action = suspend
      ? "customer_suspension_attempt"
      : "customer_reactivation_attempt";
    logUserAction(req, "admin_action", action, {
      reason: reason || (suspend ? "Security concern" : "Account restored"),
      actionBy: req.user?.email || "Unknown admin",
      customerId: customerId,
      suspend: suspend,
    }).catch((logError) =>
      console.error("❌ Failed to log suspension attempt:", logError)
    );

    // Perform the suspension/reactivation
    console.log(
      "🔄 Attempting to",
      suspend ? "suspend" : "reactivate",
      "customer:",
      customerId
    );
    const success = await dbService.suspendCustomer(customerId, suspend);
    console.log("✅ Suspension operation result:", success);

    if (success) {
      // Log successful action
      const successAction = suspend
        ? "customer_suspended"
        : "customer_reactivated";
      logUserAction(req, "admin_action", successAction, {
        reason: reason || (suspend ? "Security concern" : "Account restored"),
        actionBy: req.user?.email || "Unknown admin",
        customerId: customerId,
        suspend: suspend,
      }).catch((logError) =>
        console.error("❌ Failed to log successful action:", logError)
      );

      res.json({
        success: true,
        message: suspend
          ? "Customer account suspended successfully. All devices have been deactivated."
          : "Customer account reactivated successfully. Devices restored to appropriate status.",
        customerId: customerId,
        action: suspend ? "suspended" : "reactivated",
        reason: reason || (suspend ? "Security concern" : "Account restored"),
      });
    } else {
      // Log failed action
      const failAction = suspend
        ? "customer_suspension_failed"
        : "customer_reactivation_failed";
      logUserAction(req, "admin_action", failAction, {
        reason: reason || (suspend ? "Security concern" : "Account restored"),
        error: "Customer not found",
        customerId: customerId,
      }).catch((logError) =>
        console.error("❌ Failed to log failed action:", logError)
      );

      res.status(404).json({
        success: false,
        message: "Customer not found.",
      });
    }
  } catch (error) {
    console.error("❌ Customer suspension/reactivation error:", error);
    console.error("❌ Stack trace:", error.stack);

    // Log error
    const errorAction = suspend
      ? "customer_suspension_error"
      : "customer_reactivation_error";
    logUserAction(req, "admin_action", errorAction, {
      reason: reason || (suspend ? "Security concern" : "Account restored"),
      error: error.message,
      customerId: customerId,
    }).catch((logError) =>
      console.error("❌ Failed to log suspension error:", logError)
    );

    res.status(500).json({
      success: false,
      message: suspend
        ? "Failed to suspend customer account."
        : "Failed to reactivate customer account.",
      error: error.message,
    });
  }
};

// --- PACKAGE MANAGEMENT (CRUD) ---

/**
 * Endpoint: GET /api/admin/packages
 * Retrieves a list of all packages (active and inactive). (Manager/Admin function)
 */
const getAllPackages = async (req, res) => {
  try {
    // NOTE: This simple function needs to be added to dbService.js
    const packages = await dbService.getAllPackages();
    res.json(packages);
  } catch (error) {
    console.error("Error fetching packages:", error);
    res
      .status(500)
      .json({ message: "Failed to retrieve package data for admin." });
  }
};

/**
 * Endpoint: POST /api/admin/package
 * Creates a new airtime package. (Admin-only function)
 */
// exports.createPackage = async (req, res) => {
//   const { name, description, timeSeconds, price } = req.body;

//   if (!name || !timeSeconds || !price || timeSeconds <= 0 || price <= 0) {
//     return res.status(400).json({
//       message: "Name, positive time in seconds, and price are required.",
//     });
//   }

//   try {
//     // NOTE: This function needs to be added to dbService.js
//     const packageId = await dbService.createPackage(
//       name,
//       description,
//       timeSeconds,
//       price
//     );
//     res
//       .status(201)
//       .json({ message: "Package created successfully.", packageId });
//   } catch (error) {
//     console.error("Error creating package:", error);
//     res.status(500).json({ message: "Failed to create package." });
//   }
// };

/**
 * Endpoint: POST /api/admin/packages
 * Creates a new service package.
 */
const createPackage = async (req, res) => {
  console.log("Received package creation request:", req.body);
  const { name, price, time_seconds, description, is_active } = req.body;

  // Validation with detailed feedback
  const errors = [];
  if (!name) errors.push("Package name is required");
  if (price === undefined) errors.push("Price is required");
  if (time_seconds === undefined) errors.push("Time in seconds is required");

  if (errors.length > 0) {
    console.log("Validation errors:", errors);
    return res.status(400).json({
      message: errors.join(", "),
    });
  }

  // Type validation with detailed feedback
  if (isNaN(price) || parseFloat(price) < 0) {
    return res.status(400).json({
      message: "Price must be a valid positive number",
      receivedValue: price,
    });
  }

  if (isNaN(time_seconds) || parseInt(time_seconds, 10) < 60) {
    return res.status(400).json({
      message: "Time must be a valid number of seconds (at least 60 seconds)",
      receivedValue: time_seconds,
    });
  }

  try {
    const parsedPrice = parseFloat(price);
    const parsedSeconds = parseInt(time_seconds, 10);
    console.log("Creating package with parsed values:", {
      name,
      price: parsedPrice,
      time_seconds: parsedSeconds,
      description,
      is_active,
    });

    const newId = await dbService.createNewPackage(
      name,
      parsedPrice,
      parsedSeconds,
      description || "",
      is_active === undefined ? true : !!is_active
    );

    res.status(201).json({
      message: "Service package created successfully.",
      packageId: newId,
    });
  } catch (error) {
    console.error("Package creation error:", error);
    res.status(500).json({
      message: "Failed to create service package.",
      error: error.message,
    });
  }
};

/**
 * Endpoint: PUT /api/admin/packages/:packageId
 * Updates an existing service package.
 */
const updatePackage = async (req, res) => {
  const { packageId } = req.params;
  const { name, price, time_seconds, description, is_active } = req.body;

  // Validation
  if (
    !packageId ||
    !name ||
    price === undefined ||
    time_seconds === undefined
  ) {
    return res.status(400).json({
      message: "Package ID, name, price, and time (seconds) are required.",
    });
  }
  if (
    isNaN(price) ||
    parseFloat(price) < 0 ||
    isNaN(time_seconds) ||
    parseInt(time_seconds, 10) < 60
  ) {
    return res.status(400).json({
      message:
        "Price and time must be valid positive numbers (time >= 60 seconds).",
    });
  }

  try {
    const packageIdBinary = dbService.uuidToBinary(packageId);

    if (!packageIdBinary) {
      return res.status(400).json({ message: "Invalid package ID format." });
    }

    const success = await dbService.updatePackage(
      packageIdBinary,
      name,
      parseFloat(price),
      parseInt(time_seconds, 10),
      description || "",
      !!is_active
    );

    if (success) {
      res.json({ message: "Service package updated successfully." });
    } else {
      res.status(404).json({
        message: "Service package not found or no changes were made.",
      });
    }
  } catch (error) {
    console.error("Package update error:", error);
    res.status(500).json({ message: "Failed to update service package." });
  }
};

/**
 * Endpoint: DELETE /api/admin/packages/:packageId
 * Deletes a service package.
 */
const deletePackage = async (req, res) => {
  const { packageId } = req.params;

  try {
    // Validate UUID format
    if (!dbService.sanitizeUuid(packageId)) {
      return res.status(400).json({ message: "Invalid package ID format." });
    }

    const success = await dbService.deletePackage(packageId);

    if (success) {
      res.json({ message: "Service package deleted successfully." });
    } else {
      res.status(404).json({ message: "Service package not found." });
    }
  } catch (error) {
    console.error("Package deletion error:", error);
    res.status(500).json({ message: "Failed to delete service package." });
  }
};

/**
 * Endpoint: PUT /api/admin/users/:userId
 * Updates an existing staff/admin user.
 */
const updateUser = async (req, res) => {
  const { userId } = req.params;
  // Get all potential fields from the frontend form
  const { fullname, email, password, is_manager, is_admin, is_agent } =
    req.body;

  // Debug log
  console.log("Updating user:", {
    userId,
    email,
    hasPassword: !!password,
    is_manager,
    is_admin,
    is_agent,
  });

  // Basic validation
  if (!userId || !email) {
    return res
      .status(400)
      .json({ message: "User ID and Email are required for updates." });
  }

  try {
    // Convert UUID string to binary format
    const userIdBinary = dbService.uuidToBinary(userId);

    if (!userIdBinary) {
      return res.status(400).json({ message: "Invalid user ID format." });
    }

    let passwordHash = null;
    // 1. Check if the user provided a new password
    if (password) {
      if (password.length < 8) {
        return res
          .status(400)
          .json({ message: "New password must be at least 8 characters." });
      }
      // 2. Hash the new password
      passwordHash = await bcrypt.hash(password, saltRounds);
    }

    // Convert any truthy/falsy value to 1/0 for MySQL tinyint
    const isManagerInt = is_manager ? 1 : 0; // Will convert undefined/null/false to 0
    const isAdminInt = is_admin ? 1 : 0; // Will convert undefined/null/false to 0
    const isAgentInt = is_agent ? 1 : 0; // Will convert undefined/null/false to 0

    // Validate role logic - users should have only one primary role
    const roleCount = isManagerInt + isAdminInt + isAgentInt;
    if (roleCount > 1) {
      return res.status(400).json({
        message:
          "User can have only one primary role (Agent, Manager, or Admin).",
      });
    }

    // Call the service function
    const success = await dbService.updateUser(
      userIdBinary,
      fullname,
      email,
      passwordHash,
      isManagerInt,
      isAdminInt,
      isAgentInt
    );

    if (success) {
      res.json({ message: "Staff account updated successfully." });
    } else {
      // User not found or update query failed (e.g., no rows affected)
      res
        .status(404)
        .json({ message: "Staff account not found or no changes were made." });
    }
  } catch (error) {
    console.error("Staff user update error:", error);
    res.status(500).json({
      message: "Failed to update staff account.",
      details: error.message,
    });
  }
};

// --- STAFF BASIC ACCESS FUNCTIONS ---

/**
 * Get basic dashboard statistics for staff users (read-only)
 * Endpoint: GET /api/admin/dashboard/stats
 */
const getDashboardStats = async (req, res) => {
  try {
    // Get basic counts that staff can view
    const totalCustomers = await dbService.getCustomerCount();
    const totalPackages = await dbService.getPackageCount();
    const activeDevices = await dbService.getActiveDeviceCount();

    res.json({
      totalCustomers: totalCustomers || 0,
      totalPackages: totalPackages || 0,
      activeDevices: activeDevices || 0,
      userRole: req.user.role,
    });
  } catch (error) {
    console.error("Error fetching dashboard stats:", error);
    res
      .status(500)
      .json({ message: "Failed to retrieve dashboard statistics." });
  }
};

/**
 * Get user's own profile information
 * Endpoint: GET /api/admin/profile
 */
const getUserProfile = async (req, res) => {
  try {
    const userId = req.user.id;
    const user = await dbService.getUserById(userId);

    if (!user) {
      return res.status(404).json({ message: "User profile not found." });
    }

    // Return safe user data (no password)
    const { password_hash, ...safeUserData } = user;
    res.json(safeUserData);
  } catch (error) {
    console.error("Error fetching user profile:", error);
    res.status(500).json({ message: "Failed to retrieve user profile." });
  }
};

/**
 * Create test purchase history data
 * Endpoint: POST /api/admin/debug/create-test-history
 */
const createTestHistory = async (req, res) => {
  try {
    // Get first customer and device
    const [customerRows] = await dbService.pool.query(`
      SELECT c.id as customer_id, d.id as device_id, c.phone_number, d.mac_address
      FROM customers c 
      JOIN devices d ON d.customer_id = c.id 
      LIMIT 1
    `);

    if (customerRows.length === 0) {
      return res.status(404).json({
        message:
          "No customers with devices found. Please create a customer with a device first.",
      });
    }

    const customer = customerRows[0];

    // Create test purchase history records
    const testPurchases = [
      { amount: 100, time_seconds: 3600, days_ago: 7 },
      { amount: 200, time_seconds: 7200, days_ago: 3 },
      { amount: 150, time_seconds: 5400, days_ago: 1 },
    ];

    for (let i = 0; i < testPurchases.length; i++) {
      const purchase = testPurchases[i];
      const transactionId = `TEST_TX_${Date.now()}_${i}`;

      await dbService.pool.query(
        `
        INSERT INTO payment_history (device_id, transaction_id, amount, time_seconds, created_at)
        VALUES (?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL ? DAY))
      `,
        [
          customer.device_id,
          transactionId,
          purchase.amount,
          purchase.time_seconds,
          purchase.days_ago,
        ]
      );
    }

    res.json({
      message: "Test purchase history created successfully",
      customer: {
        phone_number: customer.phone_number,
        mac_address: customer.mac_address,
      },
      testPurchases: testPurchases.length,
    });
  } catch (error) {
    console.error("Error creating test history:", error);
    res
      .status(500)
      .json({ message: "Failed to create test history", error: error.message });
  }
};

/**
 * Debug endpoint to check payment history table
 * Endpoint: GET /api/admin/debug/payment-history
 */
const debugPaymentHistory = async (req, res) => {
  try {
    const [rows] = await dbService.pool.query(`
      SELECT 
        COUNT(*) as total_records,
        MAX(created_at) as latest_purchase,
        MIN(created_at) as earliest_purchase
      FROM payment_history
    `);

    const [sampleRows] = await dbService.pool.query(`
      SELECT 
        ph.transaction_id,
        ph.amount,
        ph.time_seconds,
        ph.created_at,
        d.mac_address,
        c.phone_number
      FROM payment_history ph
      JOIN devices d ON d.id = ph.device_id
      JOIN customers c ON c.id = d.customer_id
      ORDER BY ph.created_at DESC
      LIMIT 5
    `);

    res.json({
      summary: rows[0],
      sampleRecords: sampleRows,
      message: "Debug info for payment history table",
    });
  } catch (error) {
    console.error("Debug payment history error:", error);
    res
      .status(500)
      .json({ message: "Debug query failed", error: error.message });
  }
};

/**
 * Get customer purchase and usage history
 * Endpoint: GET /api/admin/customers/:customerId/history
 */
const getCustomerHistory = async (req, res) => {
  console.log("=== getCustomerHistory CALLED ===");
  console.log("Request params:", req.params);
  console.log("User:", req.user);

  try {
    const { customerId } = req.params;
    console.log("Fetching history for customer ID:", customerId);

    // Validate customer ID format
    if (!dbService.sanitizeUuid(customerId)) {
      console.log("VALIDATION FAILED: Invalid customer ID format");
      return res.status(400).json({ message: "Invalid customer ID format." });
    }

    // Convert UUID to binary format for database query
    const customerIdBinary = dbService.uuidToBinary(customerId);
    console.log("Customer ID binary:", customerIdBinary);

    // Get customer purchase history and usage records
    console.log("About to query database for customer history...");
    let history = await dbService.getCustomerPurchaseHistory(customerIdBinary);
    console.log(
      "Retrieved history records from payment_history:",
      history ? history.length : 0
    );

    if (history && history.length > 0) {
      console.log("Sample history record:", history[0]);
    } else {
      // Fallback: Check purchases table directly
      console.log("No records in payment_history, checking purchases table...");
      const customerIdString = dbService.binaryToUuid(customerIdBinary);
      const [purchaseRows] = await dbService.pool.query(
        `
        SELECT 
          p.transaction_id,
          p.price_paid as amount,
          p.time_allocated_seconds as time_seconds,
          p.created_at,
          p.status,
          d.mac_address,
          c.phone_number
        FROM purchases p
        LEFT JOIN customers c ON c.id = UNHEX(REPLACE(p.customer_id, '-', ''))
        LEFT JOIN devices d ON d.customer_id = c.id
        WHERE p.customer_id = ?
        ORDER BY p.created_at DESC
      `,
        [customerIdString]
      );

      console.log(
        "Found",
        purchaseRows ? purchaseRows.length : 0,
        "records in purchases table"
      );

      if (purchaseRows && purchaseRows.length > 0) {
        console.log("Sample purchase record:", purchaseRows[0]);
        // Use purchase data as fallback
        history = purchaseRows;
      }
    }

    res.json({
      customerId,
      history: history || [],
      message: history.length === 0 ? "No purchase history found." : undefined,
    });
  } catch (error) {
    console.error("Error fetching customer history:", error);
    res.status(500).json({ message: "Failed to retrieve customer history." });
  }
};

/**
 * Get customer usage statistics and analytics
 * Endpoint: GET /api/admin/customers/:customerId/usage-stats
 */
const getCustomerUsageStats = async (req, res) => {
  console.log("=== getCustomerUsageStats CALLED ===");

  try {
    const { customerId } = req.params;
    console.log("Fetching usage stats for customer ID:", customerId);

    // Validate customer ID format
    if (!dbService.sanitizeUuid(customerId)) {
      return res.status(400).json({ message: "Invalid customer ID format." });
    }

    const customerIdBinary = dbService.uuidToBinary(customerId);
    const customerIdString = dbService.binaryToUuid(customerIdBinary);

    // Get customer's device info
    const [deviceRows] = await dbService.pool.query(
      `
      SELECT 
        d.id,
        d.mac_address,
        d.status,
        d.initial_time_seconds,
        d.time_consumed_seconds,
        d.last_active_start_time,
        c.phone_number
      FROM devices d
      JOIN customers c ON c.id = d.customer_id  
      WHERE d.customer_id = ?
      ORDER BY d.created_at ASC
      LIMIT 1
    `,
      [customerIdBinary]
    );

    // Get purchase statistics
    const [purchaseStats] = await dbService.pool.query(
      `
      SELECT 
        COUNT(*) as total_purchases,
        SUM(price_paid) as total_spent,
        SUM(time_allocated_seconds) as total_time_allocated,
        MAX(created_at) as last_purchase_date
      FROM purchases
      WHERE customer_id = ?
    `,
      [customerIdString]
    );

    // Get payment history for recent activity
    const [paymentHistory] = await dbService.pool.query(
      `
      SELECT 
        ph.created_at,
        ph.amount,
        ph.time_seconds,
        'Purchase' as activity_type
      FROM payment_history ph
      JOIN devices d ON d.id = ph.device_id
      WHERE d.customer_id = ?
      ORDER BY ph.created_at DESC
      LIMIT 5
    `,
      [customerIdBinary]
    );

    const device = deviceRows[0];
    const stats = purchaseStats[0];

    // Calculate usage metrics
    const timeRemaining = device
      ? Math.max(
          0,
          (device.initial_time_seconds || 0) -
            (device.time_consumed_seconds || 0)
        )
      : 0;
    const usagePercentage =
      device && device.initial_time_seconds > 0
        ? Math.round(
            ((device.time_consumed_seconds || 0) /
              device.initial_time_seconds) *
              100
          )
        : 0;

    // Format recent activity
    const recentActivity = paymentHistory.map((activity) => ({
      date: activity.created_at,
      description: `${activity.activity_type} - ${Math.floor(
        activity.time_seconds / 3600
      )}h ${Math.floor((activity.time_seconds % 3600) / 60)}m`,
      amount: `¢ ${activity.amount.toLocaleString()}`,
    }));

    const responseData = {
      customerId,
      totalPurchases: stats.total_purchases || 0,
      totalSpent: stats.total_spent || 0,
      totalTimeAllocated: stats.total_time_allocated || 0,
      totalTimeUsed: device ? device.time_consumed_seconds || 0 : 0,
      deviceStatus: device ? device.status : "NO_DEVICE",
      timeRemaining: timeRemaining,
      usagePercentage: usagePercentage,
      lastActive: device ? device.last_active_start_time : null,
      lastPurchase: stats.last_purchase_date,
      recentActivity: recentActivity,
    };

    console.log("Usage stats compiled successfully:", responseData);
    res.json(responseData);
  } catch (error) {
    console.error("Error fetching customer usage stats:", error);
    res.status(500).json({ message: "Failed to retrieve usage statistics." });
  }
};

// =============================================
// ANALYTICS & REPORTING API FUNCTIONS
// =============================================

/**
 * Get comprehensive analytics dashboard data
 */
const getAnalyticsDashboard = async (req, res) => {
  try {
    console.log("📊 Fetching analytics dashboard data");

    const { days = 30 } = req.query;
    const daysInt = parseInt(days) || 30;

    // Get dashboard metrics in parallel
    const [
      activeUsersResult,
      revenueResult,
      transactionResult,
      sessionResult,
      packageResult,
    ] = await Promise.all([
      // Active users in the last period
      db.execute(
        `
        SELECT 
          COUNT(DISTINCT customer_id) as active_users,
          COUNT(*) as total_sessions
        FROM session_analytics 
        WHERE session_start >= DATE_SUB(NOW(), INTERVAL ? DAY)
      `,
        [daysInt]
      ),

      // Revenue metrics
      db.execute(
        `
        SELECT 
          SUM(total_revenue) as total_revenue,
          COUNT(*) as total_transactions,
          AVG(total_revenue) as avg_transaction_value
        FROM package_analytics 
        WHERE date_purchased >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
      `,
        [daysInt]
      ),

      // Transaction success rate
      db.execute(
        `
        SELECT 
          SUM(success_count) as successful_transactions,
          SUM(failed_count) as failed_transactions,
          SUM(transaction_count) as total_transactions
        FROM transaction_analytics 
        WHERE transaction_date >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
      `,
        [daysInt]
      ),

      // Session metrics
      db.execute(
        `
        SELECT 
          AVG(duration_seconds) as avg_session_duration,
          SUM(data_consumed_mb) as total_data_consumed
        FROM session_analytics 
        WHERE session_start >= DATE_SUB(NOW(), INTERVAL ? DAY)
      `,
        [daysInt]
      ),

      // Top packages
      db.execute(
        `
        SELECT 
          package_name,
          SUM(purchase_count) as total_purchases,
          SUM(total_revenue) as revenue
        FROM package_analytics 
        WHERE date_purchased >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
        GROUP BY package_name
        ORDER BY total_purchases DESC
        LIMIT 5
      `,
        [daysInt]
      ),
    ]);

    const dashboardData = {
      period_days: daysInt,
      users: {
        active_users: activeUsersResult[0][0]?.active_users || 0,
        total_sessions: activeUsersResult[0][0]?.total_sessions || 0,
      },
      revenue: {
        total_revenue: parseFloat(revenueResult[0][0]?.total_revenue || 0),
        total_transactions: revenueResult[0][0]?.total_transactions || 0,
        avg_transaction_value: parseFloat(
          revenueResult[0][0]?.avg_transaction_value || 0
        ),
      },
      transactions: {
        successful: transactionResult[0][0]?.successful_transactions || 0,
        failed: transactionResult[0][0]?.failed_transactions || 0,
        total: transactionResult[0][0]?.total_transactions || 0,
        success_rate:
          transactionResult[0][0]?.total_transactions > 0
            ? (
                ((transactionResult[0][0]?.successful_transactions || 0) /
                  transactionResult[0][0]?.total_transactions) *
                100
              ).toFixed(1)
            : 0,
      },
      sessions: {
        avg_duration_minutes: Math.round(
          (sessionResult[0][0]?.avg_session_duration || 0) / 60
        ),
        total_data_consumed_gb: parseFloat(
          ((sessionResult[0][0]?.total_data_consumed || 0) / 1024).toFixed(2)
        ),
      },
      top_packages: packageResult[0] || [],
    };

    console.log("✅ Dashboard data compiled successfully:", dashboardData);
    res.json({ success: true, data: dashboardData });
  } catch (error) {
    console.error("❌ Error fetching dashboard analytics:", error);

    // Return default data structure on error
    const defaultData = {
      period_days: parseInt(req.query.days) || 30,
      users: { active_users: 0, total_sessions: 0 },
      revenue: {
        total_revenue: 0,
        total_transactions: 0,
        avg_transaction_value: 0,
      },
      transactions: { successful: 0, failed: 0, total: 0, success_rate: 0 },
      sessions: { avg_duration_minutes: 0, total_data_consumed_gb: 0 },
      top_packages: [],
    };

    res.json({ success: true, data: defaultData });
  }
};

/**
 * Get real-time metrics
 */
const getRealtimeMetrics = async (req, res) => {
  try {
    const [metrics] = await db.execute(`
      SELECT 
        metric_name,
        metric_value,
        last_updated
      FROM realtime_metrics
      ORDER BY metric_name
    `);

    const formattedMetrics = {};
    metrics.forEach((metric) => {
      try {
        const parsedValue =
          typeof metric.metric_value === "string"
            ? JSON.parse(metric.metric_value)
            : metric.metric_value;

        formattedMetrics[metric.metric_name] = {
          ...parsedValue,
          last_updated: metric.last_updated,
        };
      } catch (parseError) {
        console.warn(
          `Failed to parse metric ${metric.metric_name}:`,
          parseError
        );
        formattedMetrics[metric.metric_name] = {
          count: 0,
          last_updated: metric.last_updated,
        };
      }
    });

    res.json({ success: true, data: formattedMetrics });
  } catch (error) {
    console.error("❌ Error fetching realtime metrics:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch realtime metrics",
    });
  }
};

/**
 * Get package performance analytics
 */
const getPackageAnalytics = async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const daysInt = parseInt(days) || 30;

    const [packages] = await db.execute(
      `
      SELECT 
        package_name,
        package_price,
        SUM(purchase_count) as total_purchases,
        SUM(total_revenue) as total_revenue,
        COUNT(DISTINCT customer_id) as unique_customers
      FROM package_analytics 
      WHERE date_purchased >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
      GROUP BY package_name, package_price
      ORDER BY total_purchases DESC
    `,
      [daysInt]
    );

    res.json({ success: true, data: packages });
  } catch (error) {
    console.error("❌ Error fetching package analytics:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch package analytics",
    });
  }
};

/**
 * Update a real-time metric
 */
const updateRealtimeMetric = async (req, res) => {
  try {
    const { metric_name, metric_value } = req.body;

    if (!metric_name || !metric_value) {
      return res.status(400).json({
        success: false,
        message: "metric_name and metric_value are required",
      });
    }

    await db.execute(
      `
      INSERT INTO realtime_metrics (metric_name, metric_value) 
      VALUES (?, ?)
      ON DUPLICATE KEY UPDATE 
        metric_value = VALUES(metric_value),
        last_updated = CURRENT_TIMESTAMP
    `,
      [metric_name, JSON.stringify(metric_value)]
    );

    res.json({
      success: true,
      message: "Metric updated successfully",
    });
  } catch (error) {
    console.error("❌ Error updating realtime metric:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update metric",
    });
  }
};

/**
 * Track session and user activity for analytics
 */
const trackSession = async (req, res) => {
  try {
    const { session_id, event_type, event_data } = req.body;

    if (!session_id || !event_type) {
      return res.status(400).json({
        success: false,
        message: "Session ID and event type are required",
      });
    }

    const userId = req.user.id;
    const eventDataObj =
      typeof event_data === "string"
        ? JSON.parse(event_data)
        : event_data || {};

    // Handle different event types
    switch (event_type) {
      case "session_start":
        await handleSessionStart(session_id, userId, eventDataObj);
        break;

      case "session_end":
        await handleSessionEnd(session_id, userId, eventDataObj);
        break;

      case "page_view":
        await handlePageView(session_id, userId, eventDataObj);
        break;

      case "user_action":
        await handleUserAction(session_id, userId, eventDataObj);
        break;

      case "purchase":
        await handlePurchaseEvent(session_id, userId, eventDataObj);
        break;

      case "heartbeat":
        await handleHeartbeat(session_id, userId, eventDataObj);
        break;

      default:
        // Map unknown event types to valid ENUM values
        let mappedActionType = event_type;
        const validActionTypes = [
          "login",
          "logout",
          "purchase",
          "session_start",
          "session_end",
          "page_view",
          "error",
        ];

        if (!validActionTypes.includes(event_type)) {
          // Map common event types to valid ENUM values
          switch (event_type) {
            case "user_action":
            case "heartbeat":
            case "interaction":
              mappedActionType = "page_view"; // Treat as page interaction
              break;
            case "login_attempt":
            case "authentication":
              mappedActionType = "login";
              break;
            case "logout_action":
            case "disconnect":
              mappedActionType = "logout";
              break;
            case "purchase_attempt":
            case "payment":
              mappedActionType = "purchase";
              break;
            case "session_activity":
              mappedActionType = "session_start";
              break;
            case "error_event":
            case "exception":
              mappedActionType = "error";
              break;
            default:
              // For any unmapped event type, use 'page_view' as default
              mappedActionType = "page_view";
              // Store the original event type in action_details for reference
              eventDataObj.original_event_type = event_type;
          }
        }

        // Generic event tracking with mapped action type
        await db.execute(
          `INSERT INTO user_behavior_tracking 
           (customer_id, action_type, action_details, session_duration_minutes, timestamp, ip_address) 
           VALUES (?, ?, ?, ?, NOW(), ?)`,
          [
            userId,
            mappedActionType,
            JSON.stringify(eventDataObj),
            0,
            req.ip || "127.0.0.1",
          ]
        );
    }

    res.json({
      success: true,
      message: "Event tracked successfully",
    });
  } catch (error) {
    console.error("Track session error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to track session event",
    });
  }
};

// Helper function to convert Date to MySQL DATETIME format
const formatDateForMySQL = (date) => {
  if (!date) date = new Date();
  if (typeof date === "string") date = new Date(date);

  return date.toISOString().slice(0, 19).replace("T", " ");
};

// Helper functions for session tracking
const handleSessionStart = async (sessionId, userId, eventData) => {
  try {
    // Record in session_analytics (using customer_id column, not user_id)
    await db.execute(
      `INSERT INTO session_analytics 
       (customer_id, session_id, session_start, ip_address) 
       VALUES (?, ?, ?, ?)`,
      [
        userId,
        sessionId,
        formatDateForMySQL(eventData.session_start),
        eventData.ip_address || null,
      ]
    );

    // Update realtime metrics
    await db.execute(
      `UPDATE realtime_metrics 
       SET metric_value = JSON_SET(COALESCE(metric_value, '{}'), '$.count', 
           JSON_EXTRACT(COALESCE(metric_value, '{}'), '$.count') + 1)
       WHERE metric_name = 'active_sessions'`
    );

    // Record behavior event (using customer_id column)
    await db.execute(
      `INSERT INTO user_behavior_tracking 
       (customer_id, action_type, action_details, timestamp) 
       VALUES (?, 'session_start', ?, NOW())`,
      [userId, JSON.stringify(eventData)]
    );
  } catch (error) {
    console.error("Error handling session start:", error);
  }
};

const handleSessionEnd = async (sessionId, userId, eventData) => {
  try {
    // Update session_analytics with end time and duration (using customer_id)
    await db.execute(
      `UPDATE session_analytics 
       SET session_end = ?, duration_seconds = ?, data_consumed_mb = ?, session_status = 'completed' 
       WHERE session_id = ? AND customer_id = ?`,
      [
        formatDateForMySQL(eventData.session_end),
        eventData.session_duration_seconds || 0,
        eventData.data_consumed_mb || 0,
        sessionId,
        userId,
      ]
    );

    // Update realtime metrics
    await db.execute(
      `UPDATE realtime_metrics 
       SET metric_value = JSON_SET(COALESCE(metric_value, '{}'), '$.count', 
           GREATEST(0, JSON_EXTRACT(COALESCE(metric_value, '{}'), '$.count') - 1))
       WHERE metric_name = 'active_sessions'`
    );

    // Record behavior event
    await db.execute(
      `INSERT INTO user_behavior_tracking 
       (customer_id, action_type, action_details, timestamp) 
       VALUES (?, 'session_end', ?, NOW())`,
      [userId, JSON.stringify(eventData)]
    );
  } catch (error) {
    console.error("Error handling session end:", error);
  }
};

const handlePageView = async (sessionId, userId, eventData) => {
  try {
    await db.execute(
      `INSERT INTO user_behavior_tracking 
       (customer_id, action_type, action_details, timestamp) 
       VALUES (?, 'page_view', ?, NOW())`,
      [userId, JSON.stringify(eventData)]
    );
  } catch (error) {
    console.error("Error handling page view:", error);
  }
};

const handleUserAction = async (sessionId, userId, eventData) => {
  try {
    await db.execute(
      `INSERT INTO user_behavior_tracking 
       (customer_id, action_type, action_details, timestamp) 
       VALUES (?, 'logout', ?, NOW())`,
      [userId, JSON.stringify(eventData)]
    );
  } catch (error) {
    console.error("Error handling user action:", error);
  }
};

const handlePurchaseEvent = async (sessionId, userId, eventData) => {
  try {
    // Record purchase in transaction_analytics (using correct column names)
    await db.execute(
      `INSERT INTO transaction_analytics 
       (transaction_date, transaction_hour, transaction_count, total_amount, success_count, failed_count) 
       VALUES (CURDATE(), HOUR(NOW()), 1, ?, 1, 0)
       ON DUPLICATE KEY UPDATE
         transaction_count = transaction_count + 1,
         total_amount = total_amount + ?,
         success_count = success_count + 1`,
      [eventData.amount, eventData.amount]
    );

    // Update package analytics (adding missing purchase_hour)
    await db.execute(
      `INSERT INTO package_analytics (package_id, package_name, package_price, purchase_count, total_revenue, customer_id, date_purchased, purchase_hour) 
       VALUES (?, ?, ?, 1, ?, ?, CURDATE(), HOUR(NOW())) 
       ON DUPLICATE KEY UPDATE 
         purchase_count = purchase_count + 1, 
         total_revenue = total_revenue + ?`,
      [
        eventData.package_id,
        eventData.package_name,
        eventData.package_price || eventData.amount,
        eventData.amount,
        userId,
        eventData.amount,
      ]
    );

    // Record behavior event (using correct column names)
    await db.execute(
      `INSERT INTO user_behavior_tracking 
       (customer_id, action_type, action_details, timestamp) 
       VALUES (?, 'purchase', ?, NOW())`,
      [userId, JSON.stringify(eventData)]
    );

    // Update today's revenue
    await db.execute(
      `UPDATE realtime_metrics 
       SET metric_value = JSON_SET(COALESCE(metric_value, '{}'), '$.amount', 
           JSON_EXTRACT(COALESCE(metric_value, '{}'), '$.amount') + ?)
       WHERE metric_name = 'today_revenue'`,
      [parseFloat(eventData.amount)]
    );
  } catch (error) {
    console.error("Error handling purchase event:", error);
  }
};

const handleHeartbeat = async (sessionId, userId, eventData) => {
  try {
    // Update session with active time (using customer_id)
    await db.execute(
      `UPDATE session_analytics 
       SET duration_seconds = ?, updated_at = NOW() 
       WHERE session_id = ? AND customer_id = ?`,
      [eventData.active_time_seconds || 0, sessionId, userId]
    );
  } catch (error) {
    console.error("Error handling heartbeat:", error);
  }
};

module.exports = {
  getAllUsers,
  createUser,
  updateUser,
  deleteUser,
  getAllCustomers,
  deleteCustomer,
  suspendCustomer,
  allocateTime,
  getAllPackages,
  createPackage,
  updatePackage,
  deletePackage,
  getDashboardStats,
  getUserProfile,
  getCustomerHistory,
  getCustomerUsageStats,
  debugPaymentHistory,
  createTestHistory,
  // Analytics & Reporting API
  getAnalyticsDashboard,
  getRealtimeMetrics,
  getPackageAnalytics,
  updateRealtimeMetric,
  trackSession,
};

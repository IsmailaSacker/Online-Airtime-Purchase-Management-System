// /server/services/dbService.js

const pool = require("../config/db");
const { v4: uuidv4 } = require("uuid");
//const { getAllUsers } = require("../controllers/adminController");

// =========================================================
// UUID/BINARY HELPERS
// =========================================================

/**
 * Validates and sanitizes a UUID string
 */
const sanitizeUuid = (uuidString) => {
  if (!uuidString) return null;
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuidString) ? uuidString : null;
};

/**
 * Converts a standard UUID string to MySQL's efficient BINARY(16) Buffer.
 */
const uuidToBinary = (uuidString) => {
  const sanitized = sanitizeUuid(uuidString);
  if (!sanitized) return null;
  try {
    return Buffer.from(sanitized.replace(/-/g, ""), "hex");
  } catch (error) {
    console.error("Error converting UUID to binary:", error);
    return null;
  }
};

/**
 * Converts a MySQL BINARY(16) Buffer back to a standard UUID string.
 */
const binaryToUuid = (binaryBuffer) => {
  if (!binaryBuffer || !Buffer.isBuffer(binaryBuffer)) return null;

  try {
    // Convert binary buffer to hex string
    const hex = binaryBuffer.toString("hex");

    // Format hex string into UUID format with hyphens
    const uuidPattern = /^(.{8})(.{4})(.{4})(.{4})(.{12})$/;
    const formattedUuid = hex.replace(uuidPattern, "$1-$2-$3-$4-$5");

    // Validate the resulting UUID
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(formattedUuid)) {
      console.error("Invalid UUID format after conversion:", formattedUuid);
      return null;
    }

    return formattedUuid;
  } catch (error) {
    console.error("Error converting binary to UUID:", error);
    return null;
  }
};

// =========================================================
// 1. CUSTOMER (Phone Login) FUNCTIONS
// =========================================================

/**
 * Creates a new customer (payer) record.
 */
async function createNewCustomer(phoneNumber, passwordHash) {
  const uuidString = uuidv4();
  const customerId = uuidToBinary(uuidString);

  await pool.query(
    "INSERT INTO customers (id, phone_number, password_hash) VALUES (?, ?, ?)",
    [customerId, phoneNumber, passwordHash]
  );
  return customerId; // Return the binary ID
}

/**
 * Retrieves a customer by phone number for login/authentication.
 */
async function getCustomerByPhoneNumber(phoneNumber) {
  const [rows] = await pool.query(
    "SELECT * FROM customers WHERE phone_number = ?",
    [phoneNumber]
  );
  const customer = rows[0];
  if (customer) {
    customer.id = binaryToUuid(customer.id);
  }
  return customer;
}

/**
 * Retrieves a customer by their binary ID (for internal use).
 */
async function getCustomerById(customerIdBinary) {
  const [rows] = await pool.query(
    "SELECT id, phone_number, password_hash, is_suspended, created_at FROM customers WHERE id = ?",
    [customerIdBinary]
  );
  const customer = rows[0];
  if (customer) {
    customer.id = binaryToUuid(customer.id);
  }
  return customer;
}

/**
 * Deletes a customer and all associated data (cascade delete).
 * Used by admin for removing suspicious or problematic accounts.
 * @param {string} customerId - Customer UUID string
 * @returns {boolean} - Success status
 */
async function deleteCustomer(customerId) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // Convert UUID to binary for database operations
    const customerIdBinary = uuidToBinary(customerId);

    if (!customerIdBinary) {
      throw new Error("Invalid customer ID format");
    }

    // Check if customer exists first
    const [customerRows] = await connection.query(
      "SELECT id, phone_number FROM customers WHERE id = ?",
      [customerIdBinary]
    );

    if (customerRows.length === 0) {
      await connection.rollback();
      return false; // Customer not found
    }

    const customer = customerRows[0];

    // Delete in proper order to respect foreign key constraints

    // 1. Delete purchase history (references device_id)
    await connection.query(
      `DELETE ph FROM payment_history ph 
       JOIN devices d ON d.id = ph.device_id 
       WHERE d.customer_id = ?`,
      [customerIdBinary]
    );

    // 2. Delete purchases (references customer_id as UUID string)
    const customerIdString = binaryToUuid(customerIdBinary);
    await connection.query("DELETE FROM purchases WHERE customer_id = ?", [
      customerIdString,
    ]);

    // 3. Delete session analytics (references customer_id as string)
    await connection.query(
      "DELETE FROM session_analytics WHERE customer_id = ?",
      [customerIdString]
    );

    // 4. Delete user behavior tracking (references customer_id as string)
    await connection.query(
      "DELETE FROM user_behavior_tracking WHERE customer_id = ?",
      [customerIdString]
    );

    // 5. Delete package analytics (references customer_id as string)
    await connection.query(
      "DELETE FROM package_analytics WHERE customer_id = ?",
      [customerIdString]
    );

    // 6. Delete devices (references customer_id)
    await connection.query("DELETE FROM devices WHERE customer_id = ?", [
      customerIdBinary,
    ]);

    // 7. Finally delete the customer record
    const [deleteResult] = await connection.query(
      "DELETE FROM customers WHERE id = ?",
      [customerIdBinary]
    );

    await connection.commit();

    console.log(
      `✅ Customer ${customer.phone_number} and all associated data deleted successfully`
    );
    return deleteResult.affectedRows > 0;
  } catch (error) {
    await connection.rollback();
    console.error("❌ Error deleting customer:", error);
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Suspend or reactivate a customer account
 * @param {string} customerId - Customer UUID string
 * @param {boolean} suspend - true to suspend, false to reactivate
 * @returns {boolean} - Success status
 */
async function suspendCustomer(customerId, suspend = true) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // Convert UUID to binary for database operations
    const customerIdBinary = uuidToBinary(customerId);

    if (!customerIdBinary) {
      throw new Error("Invalid customer ID format");
    }

    // Check if customer exists first
    const [customerRows] = await connection.query(
      "SELECT id, phone_number FROM customers WHERE id = ?",
      [customerIdBinary]
    );

    if (customerRows.length === 0) {
      await connection.rollback();
      return false; // Customer not found
    }

    // Update customer status - add a suspended flag or use existing status field
    // First, let's try to add a suspended column if it doesn't exist
    try {
      await connection.query(
        "ALTER TABLE customers ADD COLUMN is_suspended TINYINT(1) DEFAULT 0"
      );
    } catch (alterError) {
      // Column probably already exists, ignore the error
      console.log(
        "Column is_suspended might already exist or alter failed:",
        alterError.message
      );
    }

    // Update the suspension status
    await connection.query(
      "UPDATE customers SET is_suspended = ? WHERE id = ?",
      [suspend ? 1 : 0, customerIdBinary]
    );

    // If suspending, also set all associated devices to SUSPENDED status to prevent access
    if (suspend) {
      await connection.query(
        "UPDATE devices SET status = 'SUSPENDED' WHERE customer_id = ?",
        [customerIdBinary]
      );
    } else {
      // If reactivating, set devices to INACTIVE status (user must re-login to activate)
      await connection.query(
        "UPDATE devices SET status = 'INACTIVE' WHERE customer_id = ?",
        [customerIdBinary]
      );
    }

    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    console.error("❌ Error suspending/reactivating customer:", error);
    throw error;
  } finally {
    connection.release();
  }
}

// =========================================================
// 2. USER (Staff/Email Login) FUNCTIONS
// =========================================================

/**
 * Retrieves all staff and admin users.
 */
async function getAllUsers() {
  // Note: Do NOT return password_hash
  const [rows] = await pool.query(
    "SELECT id, fullname, email, is_manager, is_admin, is_agent, created_at FROM users ORDER BY created_at DESC"
  );
  // Convert binary IDs to UUID strings for the frontend
  return rows.map((row) => ({
    ...row,
    id: binaryToUuid(row.id),
  }));
}

/**
 * Creates a new user (staff/admin) record.
 */
async function createNewUser(
  fullname,
  email,
  passwordHash,
  isManager,
  isAdmin,
  isAgent = false
) {
  const uuidString = uuidv4();
  const userId = uuidToBinary(uuidString);

  await pool.query(
    "INSERT INTO users (id, fullname, email, password_hash, is_manager, is_admin, is_agent) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [userId, fullname, email, passwordHash, isManager, isAdmin, isAgent]
  );
  return userId; // Return the binary ID
}

async function updateUser(
  userIdBinary,
  fullname,
  email,
  passwordHash,
  isManager,
  isAdmin,
  isAgent = false
) {
  // Build base query with required fields
  let query =
    "UPDATE users SET fullname = ?, email = ?, is_manager = ?, is_admin = ?, is_agent = ?";
  // Convert any input to 0 or 1 for MySQL tinyint
  const params = [
    fullname,
    email,
    isManager ? 1 : 0, // Ensure clean 1/0 values
    isAdmin ? 1 : 0, // Ensure clean 1/0 values
    isAgent ? 1 : 0, // Ensure clean 1/0 values
  ];

  // Conditionally add password to the query if a new one was supplied
  if (passwordHash) {
    query += ", password_hash = ?";
    params.push(passwordHash);
  }

  query += " WHERE id = ?";
  params.push(userIdBinary);

  try {
    const [result] = await pool.query(query, params);
    return result.affectedRows > 0;
  } catch (error) {
    console.error("DB update user error:", error);
    throw error;
  }
}

/**
 * Retrieves a user (staff/admin) by email for login/authentication.
 */
async function getUserByEmail(email) {
  const [rows] = await pool.query("SELECT * FROM users WHERE email = ?", [
    email,
  ]);
  const user = rows[0];
  if (user) {
    user.id = binaryToUuid(user.id);
  }
  return user;
}

/**
 * Deletes a staff/admin user by their ID.
 */
async function deleteUser(userIdBinary) {
  const [result] = await pool.query("DELETE FROM users WHERE id = ?", [
    userIdBinary,
  ]);
  return result.affectedRows > 0;
}

// =========================================================
// 3. DEVICE (MAC/Session) FUNCTIONS
// =========================================================

/**
 * Creates a new device record linked to a customer. Called on first login with a new MAC.
 */
async function createNewDevice(customerIdBinary, macAddress) {
  const uuidString = uuidv4();
  const deviceId = uuidToBinary(uuidString);

  await pool.query(
    "INSERT INTO devices (id, customer_id, mac_address) VALUES (?, ?, ?)",
    [deviceId, customerIdBinary, macAddress]
  );
  return deviceId; // Return binary ID
}

/**
 * Retrieves a device (session/time account) by MAC address.
 */
async function getDeviceByMac(macAddress) {
  const [rows] = await pool.query(
    "SELECT * FROM devices WHERE mac_address = ?",
    [macAddress]
  );
  const device = rows[0];
  if (device) {
    device.id = binaryToUuid(device.id);
    device.customer_id = binaryToUuid(device.customer_id);
  }
  return device;
}

/**
 * Retrieves a device by its ID.
 */
async function getDeviceById(deviceIdBinary) {
  const [rows] = await pool.query("SELECT * FROM devices WHERE id = ?", [
    deviceIdBinary,
  ]);
  const device = rows[0];
  if (device) {
    device.id = binaryToUuid(device.id);
    device.customer_id = binaryToUuid(device.customer_id);
  }
  return device;
}

/**
 * Updates device status and last active time.
 */
async function updateDeviceStatus(deviceIdBinary, isActive) {
  const status = isActive ? "ACTIVE" : "INACTIVE";
  const query = `
    UPDATE devices 
    SET 
      status = ?,
      last_active_start_time = CASE 
        WHEN ? = 'ACTIVE' THEN NOW()
        ELSE last_active_start_time
      END
    WHERE id = ?
  `;

  try {
    const [result] = await pool.query(query, [status, status, deviceIdBinary]);
    return result.affectedRows > 0;
  } catch (error) {
    console.error("Error updating device status:", error);
    throw error;
  }
}

/**
 * Retrieves the primary device linked to a customer ID.
 */
async function getPrimaryDeviceByCustomerId(customerIdBinary) {
  const [rows] = await pool.query(
    "SELECT * FROM devices WHERE customer_id = ? LIMIT 1",
    [customerIdBinary]
  );
  const device = rows[0];
  if (device) {
    device.id = binaryToUuid(device.id);
  }
  return device;
}

/**
 * Finds all active devices belonging to a specific customer ID (for session control).
 */
async function getActiveDevicesByCustomerId(customerIdBinary) {
  const [rows] = await pool.query(
    'SELECT mac_address FROM devices WHERE customer_id = ? AND status = "ACTIVE"',
    [customerIdBinary]
  );
  return rows;
}

/**
 * Credits a device's initial time balance. Used by purchase/admin.
 */
async function creditDeviceTime(deviceIdBinary, seconds) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Get current device status
    const [device] = await connection.query(
      "SELECT initial_time_seconds, time_consumed_seconds, status FROM devices WHERE id = ?",
      [deviceIdBinary]
    );

    if (!device.length) {
      throw new Error("Device not found");
    }

    // Update the device time, only change status from EXHAUSTED to INACTIVE if time is added
    await connection.query(
      `UPDATE devices 
       SET initial_time_seconds = initial_time_seconds + ?,
           status = CASE 
             WHEN status = 'EXHAUSTED' AND ? > 0 THEN 'INACTIVE'
             ELSE status
           END,
           last_active_start_time = CASE 
             WHEN status = 'ACTIVE' THEN NOW()
             ELSE last_active_start_time
           END
       WHERE id = ?`,
      [seconds, seconds, deviceIdBinary]
    );

    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Retrieves all customers joined with their primary device status for the admin dashboard.
 */
async function getAllCustomersWithDeviceStatus() {
  const [rows] = await pool.query(`
        SELECT 
            c.id AS customer_id, 
            c.phone_number, 
            c.is_suspended,
            d.mac_address, 
            d.status, 
            d.initial_time_seconds, 
            d.time_consumed_seconds,
            c.created_at
        FROM customers c
        LEFT JOIN devices d ON c.id = d.customer_id
        ORDER BY c.created_at DESC
    `);

  return rows.map((row) => ({
    ...row,
    customer_id: binaryToUuid(row.customer_id),
    time_remaining_seconds:
      row.initial_time_seconds !== null && row.time_consumed_seconds !== null
        ? row.initial_time_seconds - row.time_consumed_seconds
        : null,
  }));
}

// =========================================================
// 4. PACKAGE MANAGEMENT FUNCTIONS
// =========================================================

/**
 * Helper function to create initial test packages if none exist
 */
async function createInitialTestPackages() {
  try {
    // First check if we already have packages
    const [existingPackages] = await pool.query(
      "SELECT COUNT(*) as count FROM packages"
    );
    if (existingPackages[0].count > 0) {
      return; // Don't create test packages if we already have some
    }

    // Test package data
    const testPackages = [
      {
        name: "Basic Plan",
        description: "1 Hour Internet Access",
        time_seconds: 3600,
        price: 50.0,
        is_active: 1,
      },
      {
        name: "Standard Plan",
        description: "3 Hours Internet Access",
        time_seconds: 10800,
        price: 120.0,
        is_active: 1,
      },
      {
        name: "Premium Plan",
        description: "6 Hours Internet Access",
        time_seconds: 21600,
        price: 200.0,
        is_active: 1,
      },
    ];

    // Insert test packages
    for (const pkg of testPackages) {
      const packageId = uuidToBinary(uuidv4());
      await pool.query(
        "INSERT INTO packages (id, name, description, time_seconds, price, is_active) VALUES (?, ?, ?, ?, ?, ?)",
        [
          packageId,
          pkg.name,
          pkg.description,
          pkg.time_seconds,
          pkg.price,
          pkg.is_active,
        ]
      );
    }
    console.log("✅ Test packages created successfully");
  } catch (error) {
    console.error("Error creating test packages:", error);
    throw error;
  }
}

/**
 * Retrieves ALL packages (active and inactive) for the ADMIN dashboard.
 */
// async function getAllPackages() {
//   const [rows] = await pool.query("SELECT * FROM packages ORDER BY price ASC");
//   return rows;
// }

async function getAllPackages() {
  try {
    await createInitialTestPackages(); // Create test packages if none exist

    const query = `
        SELECT 
            BIN_TO_UUID(id) as id,
            name,
            price,
            time_seconds,
            description,
            is_active 
        FROM packages 
        ORDER BY price ASC
    `;

    const [rows] = await pool.query(query);
    return rows.map((pkg) => ({
      ...pkg,
      is_active: !!pkg.is_active, // Convert int to boolean
    }));
  } catch (error) {
    console.error("DB get all packages error:", error);
    throw error;
  }
}

/**
 * Retrieves only active packages for the public customer view.
 */
async function getOnlyActivePackages() {
  try {
    await createInitialTestPackages(); // Create test packages if none exist

    const [rows] = await pool.query(
      "SELECT BIN_TO_UUID(id) as id, name, description, time_seconds, price, is_active FROM packages WHERE is_active = 1 ORDER BY price ASC"
    );
    return rows.map((pkg) => ({
      ...pkg,
      price: parseFloat(pkg.price), // Ensure price is a number
      is_active: true, // We know these are active since we filtered in the query
    }));
  } catch (error) {
    console.error("Error fetching active packages:", error);
    throw error;
  }
}

/**
 * Retrieves details for an active package by its ID.
 */
async function getPackageById(packageId) {
  const [rows] = await pool.query(
    "SELECT BIN_TO_UUID(id) as id, name, description, time_seconds, price FROM packages WHERE id = UUID_TO_BIN(?) AND is_active = 1",
    [packageId]
  );
  return rows[0];
}

/**
 * Creates a new package.
 */
async function createNewPackage(
  name,
  price,
  timeSeconds,
  description,
  isActive = true
) {
  const uuidString = uuidv4();
  const packageId = uuidToBinary(uuidString);

  const query = `
    INSERT INTO packages 
    (id, name, price, time_seconds, description, is_active) 
    VALUES (?, ?, ?, ?, ?, ?)
  `;
  const params = [
    packageId,
    name,
    price,
    timeSeconds,
    description,
    isActive ? 1 : 0,
  ];

  try {
    await pool.query(query, params);
    // Get the newly created package using the known UUID
    const [rows] = await pool.query(
      "SELECT BIN_TO_UUID(id) as id, name, price, time_seconds, description, is_active FROM packages WHERE id = ?",
      [packageId]
    );
    return {
      ...rows[0],
      id: uuidString, // Return the original UUID string
    };
  } catch (error) {
    console.error("DB create new package error:", error);
    throw error;
  }
}

/**
 * Updates an existing package.
 */
async function updatePackage(
  packageId,
  name,
  price,
  timeSeconds,
  description,
  isActive
) {
  const query = `
        UPDATE packages 
        SET name = ?, price = ?, time_seconds = ?, description = ?, is_active = ?
        WHERE id = ?
    `;
  const params = [
    name,
    price,
    timeSeconds,
    description,
    isActive ? 1 : 0,
    packageId,
  ];

  try {
    const [result] = await pool.query(query, params);
    return result.affectedRows > 0;
  } catch (error) {
    console.error("DB update package error:", error);
    throw error;
  }
}

/**
 * Deletes a package by its ID.
 */
async function deletePackage(packageId) {
  const query = `DELETE FROM packages WHERE id = UUID_TO_BIN(?)`;

  try {
    const [result] = await pool.query(query, [packageId]);
    return result.affectedRows > 0;
  } catch (error) {
    console.error("DB delete package error:", error);
    throw error;
  }
}

// =========================================================
// 5. PURCHASE/WEBHOOK FUNCTIONS
// =========================================================

// Track if tables have been verified
let tablesVerified = false;

// Device session management functions
async function updateDeviceSession(deviceIdBinary, status) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    if (status === "active") {
      // Check if any other device of this customer is active
      const [activeDevices] = await connection.query(
        `SELECT d2.id, d2.mac_address 
         FROM devices d1 
         JOIN devices d2 ON d1.customer_id = d2.customer_id 
         WHERE d1.id = ? 
         AND d2.id != ? 
         AND d2.status = 'ACTIVE'`,
        [deviceIdBinary, deviceIdBinary]
      );

      if (activeDevices.length > 0) {
        await connection.rollback();
        return {
          success: false,
          error: "active_session_exists",
          activeDevice: {
            id: binaryToUuid(activeDevices[0].id),
            macAddress: activeDevices[0].mac_address,
          },
        };
      }

      // Update device status and time
      await connection.query(
        `UPDATE devices 
         SET status = 'ACTIVE',
             last_active_start_time = NOW()
         WHERE id = ?`,
        [deviceIdBinary]
      );
    } else {
      // Set device as inactive
      await connection.query(
        `UPDATE devices 
         SET status = 'INACTIVE',
             time_consumed_seconds = 
               time_consumed_seconds + 
               TIMESTAMPDIFF(SECOND, last_active_start_time, NOW())
         WHERE id = ? AND status = 'ACTIVE'`,
        [deviceIdBinary]
      );
    }

    await connection.commit();
    return { success: true };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function getActiveDeviceSession(deviceIdBinary) {
  const [rows] = await pool.query(
    `SELECT id, customer_id, mac_address, status, 
            last_active_start_time, initial_time_seconds, 
            time_consumed_seconds
     FROM devices
     WHERE id = ? AND status = 'ACTIVE'`,
    [deviceIdBinary]
  );

  if (rows[0]) {
    return {
      id: binaryToUuid(rows[0].id),
      customerId: binaryToUuid(rows[0].customer_id),
      macAddress: rows[0].mac_address,
      startTime: rows[0].last_active_start_time,
      initialTime: rows[0].initial_time_seconds,
      timeConsumed: rows[0].time_consumed_seconds,
    };
  }
  return null;
}

// Compatibility function for existing code
async function updateBrowserSession(customerId, deviceId, sessionId, status) {
  // Convert browser session operations to device session operations
  return await updateDeviceSession(
    deviceId,
    status === "active" ? "active" : "inactive"
  );
}

/**
 * Ensure required payment tables exist
 */
async function ensurePaymentTables() {
  // Skip if we've already verified tables
  if (tablesVerified) {
    return;
  }

  const connection = await pool.getConnection();
  try {
    console.log("Checking payment_history table...");
    // Check if payment_history table exists
    const [tables] = await connection.query(
      "SHOW TABLES LIKE 'payment_history'"
    );

    if (tables.length === 0) {
      console.log("Creating payment_history table...");
      // Create payment_history table
      await connection.query(`
        CREATE TABLE payment_history (
          id INT PRIMARY KEY AUTO_INCREMENT,
          device_id BINARY(16) NOT NULL,
          customer_id BINARY(16) NOT NULL,
          amount DECIMAL(10,2) NOT NULL,
          time_seconds INT NOT NULL,
          transaction_id VARCHAR(50) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (device_id) REFERENCES devices(id),
          FOREIGN KEY (customer_id) REFERENCES customers(id)
        )
      `);
      console.log("Payment_history table created successfully!");
    } else {
      console.log("Payment_history table already exists.");
    }

    // Mark tables as verified
    tablesVerified = true;
  } catch (error) {
    console.error("Error ensuring payment tables:", error);
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Creates a PENDING record in the purchases table.
 */
async function createPendingPurchase(
  customerIdBinary,
  packageIdString,
  price,
  seconds,
  transactionId
) {
  const uuidString = uuidv4();
  const purchaseId = uuidToBinary(uuidString);

  try {
    // purchases table structure:
    // customer_id: varchar(50) - needs UUID string
    // package_id: binary(16) - needs binary format

    // Convert customerIdBinary to UUID string for varchar(50) column
    const customerIdString = binaryToUuid(customerIdBinary);
    if (!customerIdString) {
      throw new Error("Invalid customer ID binary format");
    }

    // Convert packageIdString to binary for binary(16) column
    const packageIdBinary = uuidToBinary(packageIdString);
    if (!packageIdBinary) {
      throw new Error("Invalid package ID format");
    }

    await pool.query(
      `INSERT INTO purchases (id, customer_id, package_id, price_paid, time_allocated_seconds, transaction_id, status) 
       VALUES (?, ?, ?, ?, ?, ?, 'PENDING')`,
      [
        purchaseId,
        customerIdString, // UUID string for varchar(50)
        packageIdBinary, // Binary for binary(16)
        price,
        seconds,
        transactionId,
      ]
    );
  } catch (error) {
    console.error("Error creating purchase:", {
      error,
      customerIdBinary: customerIdBinary
        ? customerIdBinary.toString("hex")
        : null,
      packageIdString,
      price,
      seconds,
      transactionId,
    });
    throw new Error(`Failed to create purchase: ${error.message}`);
  }
}

/**
 * Retrieves a pending purchase by its transaction ID (used by webhook).
 */
async function getPendingPurchaseByTxId(transactionId) {
  const [rows] = await pool.query(
    'SELECT * FROM purchases WHERE transaction_id = ? AND status = "PENDING"',
    [transactionId]
  );
  const purchase = rows[0];
  if (purchase) {
    purchase.customer_id = binaryToUuid(purchase.customer_id);
  }
  return purchase;
}

/**
 * Marks a purchase as COMPLETED and sets the completion timestamp.
 * Also creates a record in payment_history table for tracking.
 */
async function completePurchase(transactionId) {
  try {
    // Start a transaction to ensure data consistency
    await pool.query("START TRANSACTION");

    // First, get the purchase details before marking as completed
    const [purchaseRows] = await pool.query(
      `SELECT p.*, c.id as customer_binary_id 
       FROM purchases p 
       JOIN customers c ON c.id = UNHEX(REPLACE(p.customer_id, '-', ''))
       WHERE p.transaction_id = ? AND p.status = 'PENDING'`,
      [transactionId]
    );

    if (purchaseRows.length === 0) {
      await pool.query("ROLLBACK");
      throw new Error("No pending purchase found with this transaction ID");
    }

    const purchase = purchaseRows[0];

    // Get the customer's primary device for the payment history record
    const [deviceRows] = await pool.query(
      "SELECT id FROM devices WHERE customer_id = ? ORDER BY created_at ASC LIMIT 1",
      [purchase.customer_binary_id]
    );

    // Update the purchase status
    await pool.query(
      "UPDATE purchases SET status = 'COMPLETED', completed_at = NOW() WHERE transaction_id = ? AND status = 'PENDING'",
      [transactionId]
    );

    // Insert into payment_history if device exists
    if (deviceRows.length > 0) {
      await pool.query(
        `INSERT INTO payment_history (device_id, transaction_id, amount, time_seconds, created_at)
         VALUES (?, ?, ?, ?, NOW())`,
        [
          deviceRows[0].id,
          transactionId,
          purchase.price_paid,
          purchase.time_allocated_seconds,
        ]
      );
    }

    // Commit the transaction
    await pool.query("COMMIT");
  } catch (error) {
    await pool.query("ROLLBACK");
    console.error("Error completing purchase:", error);
    throw error;
  }
}

/**
 * Get purchase history for a device
 */
async function getDevicePurchaseHistory(deviceIdBinary) {
  const [rows] = await pool.query(
    `SELECT 
      ph.transaction_id,
      ph.amount,
      ph.time_seconds,
      ph.created_at,
      d.mac_address,
      d.status,
      d.initial_time_seconds,
      d.time_consumed_seconds
     FROM payment_history ph
     JOIN devices d ON d.id = ph.device_id
     WHERE ph.device_id = ?
     ORDER BY ph.created_at DESC`,
    [deviceIdBinary]
  );
  return rows;
}

/**
 * Get current device balance and status
 */
async function getDeviceBalance(deviceIdBinary) {
  const [rows] = await pool.query(
    `SELECT 
      initial_time_seconds,
      time_consumed_seconds,
      status,
      last_active_start_time,
      GREATEST(0, initial_time_seconds - time_consumed_seconds) as remaining_seconds
     FROM devices
     WHERE id = ?`,
    [deviceIdBinary]
  );
  return rows[0];
}

/**
 * Get customer purchase history across all their devices
 */
async function getCustomerPurchaseHistory(customerIdBinary) {
  console.log(
    "DB Query: Getting purchase history for customer binary ID:",
    customerIdBinary
  );

  const [rows] = await pool.query(
    `SELECT 
      ph.transaction_id,
      ph.amount,
      ph.time_seconds,
      ph.created_at,
      d.mac_address,
      d.status,
      d.initial_time_seconds,
      d.time_consumed_seconds,
      c.phone_number
     FROM payment_history ph
     JOIN devices d ON d.id = ph.device_id
     JOIN customers c ON c.id = d.customer_id
     WHERE d.customer_id = ?
     ORDER BY ph.created_at DESC`,
    [customerIdBinary]
  );

  console.log("DB Query result: Found", rows.length, "purchase records");
  return rows;
}

// =========================================================
// 6. EXPORTS
// =========================================================

/**
 * Initialize all database tables and test data
 */
async function initializeDatabase() {
  try {
    console.log("Initializing database...");

    // Ensure devices table has all required columns for session management
    const [columns] = await pool.query("SHOW COLUMNS FROM devices");
    const columnNames = columns.map((col) => col.Field);

    // Add missing columns one by one
    const columnsToAdd = [];
    if (!columnNames.includes("status")) {
      columnsToAdd.push(
        "ADD COLUMN status ENUM('ACTIVE', 'INACTIVE', 'EXHAUSTED', 'SUSPENDED') DEFAULT 'INACTIVE'"
      );
    }
    if (!columnNames.includes("last_active_start_time")) {
      columnsToAdd.push("ADD COLUMN last_active_start_time TIMESTAMP NULL");
    }
    if (!columnNames.includes("initial_time_seconds")) {
      columnsToAdd.push("ADD COLUMN initial_time_seconds INT DEFAULT 0");
    }
    if (!columnNames.includes("time_consumed_seconds")) {
      columnsToAdd.push("ADD COLUMN time_consumed_seconds INT DEFAULT 0");
    }

    // Only run ALTER TABLE if there are columns to add
    if (columnsToAdd.length > 0) {
      await pool.query(`ALTER TABLE devices ${columnsToAdd.join(", ")}`);
    }

    // Check if status ENUM includes 'SUSPENDED'
    try {
      const [statusColumn] = await pool.query(
        "SHOW COLUMNS FROM devices WHERE Field = 'status'"
      );
      if (statusColumn.length > 0) {
        const enumValues = statusColumn[0].Type;
        if (!enumValues.includes("SUSPENDED")) {
          console.log("🔄 Adding SUSPENDED status to devices ENUM...");
          await pool.query(
            "ALTER TABLE devices MODIFY COLUMN status ENUM('ACTIVE', 'INACTIVE', 'EXHAUSTED', 'SUSPENDED') DEFAULT 'INACTIVE'"
          );
          console.log("✅ SUSPENDED status added to devices table");
        }
      }
    } catch (enumError) {
      console.log("⚠️ Could not update device status ENUM:", enumError.message);
    }

    console.log("✅ Device session columns verified");

    // First ensure all required tables exist
    await ensurePaymentTables();
    // Then create test packages if needed
    await createInitialTestPackages();

    // Start periodic cleanup of stale device sessions
    setInterval(async () => {
      try {
        // Reset devices that have been active for too long without updates
        await pool.query(`
          UPDATE devices 
          SET status = 'INACTIVE',
              time_consumed_seconds = 
                time_consumed_seconds + 
                TIMESTAMPDIFF(SECOND, last_active_start_time, NOW())
          WHERE status = 'ACTIVE' 
          AND last_active_start_time < DATE_SUB(NOW(), INTERVAL 1 MINUTE)
        `);
      } catch (error) {
        console.error("Error cleaning up stale device sessions:", error);
      }
    }, 60000); // Run every minute

    console.log("Database initialization complete!");
  } catch (error) {
    console.error("Error initializing database:", error);
    throw error;
  }
}

// --- STAFF DASHBOARD FUNCTIONS ---

/**
 * Get total customer count for dashboard stats
 */
async function getCustomerCount() {
  const [rows] = await pool.query("SELECT COUNT(*) as count FROM customers");
  return rows[0].count;
}

/**
 * Get total package count for dashboard stats
 */
async function getPackageCount() {
  const [rows] = await pool.query(
    "SELECT COUNT(*) as count FROM packages WHERE is_active = 1"
  );
  return rows[0].count;
}

/**
 * Get active device count for dashboard stats
 */
async function getActiveDeviceCount() {
  const [rows] = await pool.query(
    "SELECT COUNT(*) as count FROM devices WHERE status = 'ACTIVE'"
  );
  return rows[0].count;
}

/**
 * Get user by ID for profile viewing
 */
async function getUserById(userId) {
  const userIdBinary = uuidToBinary(userId);
  const [rows] = await pool.query("SELECT * FROM users WHERE id = ?", [
    userIdBinary,
  ]);
  const user = rows[0];
  if (user) {
    user.id = binaryToUuid(user.id);
  }
  return user;
}

module.exports = {
  // Helpers
  sanitizeUuid,
  uuidToBinary,
  binaryToUuid,
  pool,
  createInitialTestPackages,
  ensurePaymentTables,
  initializeDatabase,
  updateDeviceSession,
  getActiveDeviceSession,
  updateBrowserSession, // Kept for backwards compatibility

  // Customer (Phone)
  createNewCustomer,
  getCustomerByPhoneNumber,
  getCustomerById,
  deleteCustomer,
  suspendCustomer,

  // User (Staff/Admin)
  createNewUser,
  getUserByEmail,
  deleteUser,
  updateUser,
  getAllUsers,

  // Device (MAC/Session)
  createNewDevice,
  getDeviceByMac,
  getDeviceById,
  getPrimaryDeviceByCustomerId,
  getActiveDevicesByCustomerId,
  creditDeviceTime,
  updateDeviceStatus,
  getAllCustomersWithDeviceStatus,

  // Packages
  getAllPackages, // For Admin
  getOnlyActivePackages, // For Customer
  getPackageById,
  createNewPackage,
  updatePackage,
  deletePackage,

  // Purchases
  createPendingPurchase,
  getPendingPurchaseByTxId,
  completePurchase,
  getDevicePurchaseHistory,
  getDeviceBalance,
  getCustomerPurchaseHistory,

  // Staff Dashboard Functions
  getCustomerCount,
  getPackageCount,
  getActiveDeviceCount,
  getUserById,
};

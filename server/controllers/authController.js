// /server/controllers/authController.js

const dbService = require("../services/dbService");
const routerController = require("../services/routerController");
const pool = require("../config/db");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const ActivityLogger = require("../services/activityLogger");
const { logUserAction } = require("../middleware/smartActivityLogger");

// =========================================================
// 1. CUSTOMER (Phone) LOGIC
// =========================================================

/**
 * Endpoint: POST /api/auth/customer/register
 * Creates a new customer account using phone number, password, and MAC address.
 */
exports.registerCustomer = async (req, res) => {
  const { phoneNumber, password, macAddress } = req.body;

  // Basic validation
  if (!phoneNumber || !password || !macAddress) {
    return res.status(400).json({
      message: "Phone number, password, and MAC address are required.",
    });
  }

  // Validate phone number format
  if (!/^\+233\d{9}$/.test(phoneNumber)) {
    return res
      .status(400)
      .json({ message: "Phone number must be in format +233XXXXXXXXX" });
  }

  // Validate password length
  if (password.length < 6) {
    return res
      .status(400)
      .json({ message: "Password must be at least 6 characters long" });
  }

  // Validate MAC address format
  if (!/^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/.test(macAddress)) {
    return res.status(400).json({ message: "Invalid MAC address format" });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Check if phone number already exists
    const existingCustomer = await dbService.getCustomerByPhoneNumber(
      phoneNumber
    );
    if (existingCustomer) {
      return res
        .status(409)
        .json({ message: "Phone number already registered." });
    }

    // Check if MAC address already exists
    const existingDevice = await dbService.getDeviceByMac(macAddress);
    if (existingDevice) {
      return res.status(409).json({
        message:
          "Device already registered. Please use a different device or contact support.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // Create new customer
    const customerIdBinary = await dbService.createNewCustomer(
      phoneNumber,
      passwordHash
    );

    // Create new device for the customer
    const deviceIdBinary = await dbService.createNewDevice(
      customerIdBinary,
      macAddress
    );

    await connection.commit();

    const customerId = dbService.binaryToUuid(customerIdBinary);
    const deviceId = dbService.binaryToUuid(deviceIdBinary);

    console.log("New customer registered:", {
      customerId,
      phoneNumber,
      deviceId,
      macAddress,
    });

    res.status(201).json({
      message:
        "Account created successfully! You can now log in and purchase internet packages.",
      customerId,
      deviceId,
    });
  } catch (error) {
    await connection.rollback();

    if (error.code === "ER_DUP_ENTRY") {
      if (error.message.includes("phone_number")) {
        return res
          .status(409)
          .json({ message: "Phone number already registered." });
      } else if (error.message.includes("mac_address")) {
        return res.status(409).json({ message: "Device already registered." });
      }
      return res
        .status(409)
        .json({ message: "Account or device already exists." });
    }

    console.error("Customer registration error:", error);
    res.status(500).json({ message: "Server error during registration." });
  } finally {
    connection.release();
  }
};

/**
 * Endpoint: POST /api/auth/customer/login
 * Authenticates customer, links/checks device (MAC), enforces single session, and starts the timer.
 */
exports.loginCustomer = async (req, res) => {
  const { phoneNumber, password } = req.body;
  let connection;
  // NOTE: This relies on Express being configured to get the remote IP.
  const requestingIp = req.ip;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // A. AUTHENTICATION (Check 'customers' table)
    const customer = await dbService.getCustomerByPhoneNumber(phoneNumber);
    if (
      !customer ||
      !(await bcrypt.compare(password, customer.password_hash))
    ) {
      await connection.rollback();

      // Log failed authentication attempt
      await ActivityLogger.logAuth({
        userId: null,
        userType: "customer",
        userPhone: phoneNumber,
        action: "login_failed",
        req,
        success: false,
        failureReason: "Invalid credentials",
      });

      return res
        .status(401)
        .json({ message: "Invalid phone number or password." });
    }

    // Check if customer is suspended
    if (customer.is_suspended) {
      await connection.rollback();

      // Log suspended customer login attempt
      await ActivityLogger.logAuth({
        userId: customer.id,
        userType: "customer",
        userPhone: phoneNumber,
        action: "login_failed",
        req,
        success: false,
        failureReason: "Account suspended",
      });

      return res
        .status(403)
        .json({
          message: "Your account has been suspended. Please contact support.",
        });
    }

    const customerIdBinary = dbService.uuidToBinary(customer.id);

    // B. MAC ADDRESS CAPTURE & DEVICE LINKING
    const macAddress = await routerController.captureMacAddress(requestingIp);
    if (!macAddress) {
      await connection.rollback();
      return res.status(500).json({
        message: "Cannot identify device MAC address for access control.",
      });
    }

    let device = await dbService.getDeviceByMac(macAddress);
    let deviceIdBinary;

    if (!device) {
      // New device: create and link to this customer
      deviceIdBinary = await dbService.createNewDevice(
        customerIdBinary,
        macAddress
      );
      device = await dbService.getDeviceById(deviceIdBinary);
    } else {
      deviceIdBinary = dbService.uuidToBinary(device.id);
    }

    // CRITICAL CHECK: Check ownership (prevent MAC address theft)
    if (device.customer_id !== customer.id) {
      await connection.rollback();
      return res
        .status(403)
        .json({ message: "Device is already registered to another account." });
    }

    // C. ENFORCE ONE SESSION PER ACCOUNT (Revoke any other active session)
    const activeDevices = await dbService.getActiveDevicesByCustomerId(
      customerIdBinary
    );

    for (const activeDevice of activeDevices) {
      const activeMac = activeDevice.mac_address;

      // If the active MAC is not the current device, revoke it.
      if (activeMac !== macAddress) {
        await routerController.revokeAccess(activeMac);
        await connection.query(
          "UPDATE devices SET status = 'INACTIVE', last_active_start_time = NULL WHERE mac_address = ?",
          [activeMac]
        );
        console.log(
          `[Session Control] Revoked OLD session for MAC: ${activeMac}`
        );
      }
    }

    // D. TIME CHECK & ACCESS GRANT
    const remainingTime =
      device.initial_time_seconds - device.time_consumed_seconds;

    if (remainingTime <= 0) {
      await connection.query(
        "UPDATE devices SET status = 'EXHAUSTED' WHERE id = ?",
        [deviceIdBinary]
      );
      await connection.commit();
      return res
        .status(403)
        .json({ message: "Access time exhausted. Please purchase more." });
    }

    // Grant network access and start timer
    await routerController.grantAccess(macAddress);
    await connection.query(
      "UPDATE devices SET status = 'ACTIVE', last_active_start_time = NOW() WHERE id = ?",
      [deviceIdBinary]
    );

    // E. RESPONSE & TOKEN
    const token = jwt.sign(
      {
        id: customer.id, // String UUID
        phone: phoneNumber,
        role: "customer",
      },
      process.env.JWT_SECRET,
      { expiresIn: "8h" }
    );

    await connection.commit();

    // Log successful login
    await ActivityLogger.logAuth({
      userId: customer.id,
      userType: "customer",
      userPhone: phoneNumber,
      action: "login_success",
      req,
      success: true,
      metadata: {
        deviceId: device.id,
        macAddress,
        remainingTime,
        deviceStatus: device.status,
      },
    });

    res.json({
      message: "Login successful. Timer started.",
      token,
      deviceId: device.id,
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Customer Login error:", error);

    // Log failed login
    await ActivityLogger.logAuth({
      userId: null,
      userType: "customer",
      userPhone: phoneNumber,
      action: "login_failed",
      req,
      success: false,
      failureReason: error.message,
    });

    res.status(500).json({ message: "Server error during login." });
  } finally {
    if (connection) connection.release();
  }
};

// =========================================================
// 2. USER/STAFF (Email) LOGIC
// =========================================================

/**
 * Endpoint: POST /api/auth/user/login
 * Authenticates staff/admin users using email and password.
 */
exports.loginUser = async (req, res) => {
  const { email, password } = req.body;

  // Basic validation
  if (!email || !password) {
    return res
      .status(400)
      .json({ message: "Email and password are required." });
  }

  try {
    // A. AUTHENTICATION (Check 'users' table)
    const user = await dbService.getUserByEmail(email);
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    // B. TOKEN: User/Staff token (Include roles for middleware)
    const isAdmin = user.is_admin === 1;
    const isManager = user.is_manager === 1;
    const isAgent = user.is_agent === 1;

    // Determine primary role (highest privilege first)
    // Since this is admin login, users with no special roles are "staff"
    const role = isAdmin
      ? "admin"
      : isManager
      ? "manager"
      : isAgent
      ? "agent"
      : "staff";

    const token = jwt.sign(
      {
        id: user.id, // String UUID
        email: email,
        fullname: user.fullname,
        role: role,
        isAdmin: isAdmin,
        isManager: isManager,
        isAgent: isAgent,
      },
      process.env.JWT_SECRET,
      { expiresIn: "8h" }
    );

    // Log successful admin/staff login
    await ActivityLogger.logAuth({
      userId: user.id,
      userType: role, // Use the determined role (admin, manager, agent, staff)
      userPhone: email, // Use email as identifier for staff
      userRole: role,
      action: "admin_login_success",
      req,
      success: true,
      metadata: {
        email,
        fullname: user.fullname,
        isAdmin,
        isManager,
        isAgent,
        loginType: "staff_portal",
      },
    });

    res.json({
      message: `Login successful. Role: ${role}`,
      token,
      role,
      isAdmin,
      isManager,
      isAgent,
      email,
      fullname: user.fullname,
    });
  } catch (error) {
    console.error("User Login error:", error);

    // Log failed admin/staff login
    await ActivityLogger.logAuth({
      userId: null,
      userType: "anonymous",
      userPhone: email,
      action: "admin_login_failed",
      req,
      success: false,
      failureReason: error.message,
      metadata: {
        email,
        loginType: "staff_portal",
      },
    });

    res.status(500).json({ message: "Server error during login." });
  }
};

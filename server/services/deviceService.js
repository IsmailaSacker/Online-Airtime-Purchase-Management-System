const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

class DeviceService {
  // Register a new device for a customer
  async registerDevice(customerId, macAddress) {
    const deviceId = Buffer.from(uuidv4().replace(/-/g, ""), "hex");
    const query = `
            INSERT INTO devices (id, customer_id, mac_address, initial_time_seconds, 
                               time_consumed_seconds, status)
            VALUES (?, ?, ?, 0, 0, 'INACTIVE')`;

    await db.execute(query, [deviceId, customerId, macAddress]);
    return deviceId;
  }

  // Update device time when package is purchased
  async allocateTime(deviceId, timeSeconds) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      // Get current device status with FOR UPDATE lock to prevent concurrent updates
      const [currentDevice] = await connection.execute(
        `SELECT initial_time_seconds, time_consumed_seconds, status, last_active_start_time 
         FROM devices WHERE id = ? FOR UPDATE`,
        [deviceId]
      );

      if (!currentDevice.length) {
        throw new Error("Device not found");
      }

      const device = currentDevice[0];
      let currentSessionTime = 0;

      // Calculate current session time if device is active
      if (device.status === "ACTIVE" && device.last_active_start_time) {
        currentSessionTime = Math.floor(
          (Date.now() - device.last_active_start_time.getTime()) / 1000
        );
      }

      // Calculate total consumed time including current session
      const totalConsumedTime =
        device.time_consumed_seconds + currentSessionTime;

      // Update device time, consumed time, and status
      const query = `
        UPDATE devices 
        SET initial_time_seconds = initial_time_seconds + ?,
            time_consumed_seconds = ?,
            status = CASE 
              WHEN ? > 0 THEN 'ACTIVE'
              WHEN initial_time_seconds <= time_consumed_seconds THEN 'EXHAUSTED'
              ELSE status 
            END,
            last_active_start_time = CASE
              WHEN status != 'ACTIVE' AND ? > 0 THEN NOW()
              ELSE last_active_start_time
            END
        WHERE id = ?`;

      await connection.execute(query, [
        timeSeconds,
        totalConsumedTime,
        timeSeconds,
        timeSeconds,
        deviceId,
      ]);

      await connection.commit();

      // Return updated status
      return {
        previousTime: device.initial_time_seconds,
        newTime: device.initial_time_seconds + timeSeconds,
        consumedTime: totalConsumedTime,
        currentSessionTime,
        status: timeSeconds > 0 ? "ACTIVE" : device.status,
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // Check for active sessions for a customer
  async getActiveSessionForCustomer(customerId) {
    try {
      const [rows] = await db.execute(
        `SELECT id, mac_address, status, last_active_start_time 
         FROM devices 
         WHERE customer_id = ? AND status = 'ACTIVE'`,
        [customerId]
      );

      if (rows.length > 0) {
        // Convert binary ID to UUID string
        const activeDevice = rows[0];
        activeDevice.id = activeDevice.id
          .toString("hex")
          .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
        return activeDevice;
      }
      return null;
    } catch (error) {
      console.error("Error checking active sessions:", error);
      throw error;
    }
  }

  // Start tracking device activity
  async startSession(deviceId, customerId) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      // Check for any active sessions for this customer
      const [activeDevices] = await connection.execute(
        `SELECT id, mac_address 
         FROM devices 
         WHERE customer_id = ? AND status = 'ACTIVE'
         AND id != ?
         FOR UPDATE`,
        [customerId, deviceId]
      );

      if (activeDevices.length > 0) {
        await connection.rollback();
        const activeDevice = activeDevices[0];
        return {
          success: false,
          error: "active_session_exists",
          activeDevice: {
            id: activeDevice.id
              .toString("hex")
              .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5"),
            macAddress: activeDevice.mac_address,
          },
        };
      }

      // No active sessions found, proceed with starting this session
      const deviceIdBinary = Buffer.from(deviceId.replace(/-/g, ""), "hex");
      const [result] = await connection.execute(
        `UPDATE devices 
         SET last_active_start_time = NOW(),
             status = 'ACTIVE'
         WHERE id = ? AND status != 'EXHAUSTED'`,
        [deviceIdBinary]
      );

      await connection.commit();
      return {
        success: result.affectedRows > 0,
        error: null,
      };
    } catch (error) {
      await connection.rollback();
      console.error("Error starting session:", error);
      throw error;
    } finally {
      connection.release();
    }
  }

  // Update consumed time and check if exhausted
  async updateConsumedTime(deviceId) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      // Convert UUID to binary if it's a string
      const deviceIdBinary =
        typeof deviceId === "string"
          ? Buffer.from(deviceId.replace(/-/g, ""), "hex")
          : deviceId;

      // First get the current device state
      const [devices] = await connection.execute(
        `SELECT 
          initial_time_seconds,
          time_consumed_seconds,
          last_active_start_time,
          status
        FROM devices 
        WHERE id = ? 
        FOR UPDATE`,
        [deviceIdBinary]
      );

      if (!devices.length) {
        await connection.rollback();
        return false;
      }

      const device = devices[0];

      // Only update if the device is ACTIVE and has a last_active_start_time
      if (device.status === "ACTIVE" && device.last_active_start_time) {
        const elapsedSeconds = Math.floor(
          (Date.now() - device.last_active_start_time.getTime()) / 1000
        );

        const newConsumedTime = device.time_consumed_seconds + elapsedSeconds;
        const isExhausted = newConsumedTime >= device.initial_time_seconds;

        // Update the device state
        await connection.execute(
          `UPDATE devices 
           SET time_consumed_seconds = ?,
               status = ?,
               last_active_start_time = CASE 
                 WHEN ? = 'ACTIVE' THEN NOW()
                 ELSE NULL
               END
           WHERE id = ?`,
          [
            newConsumedTime,
            isExhausted ? "EXHAUSTED" : "ACTIVE",
            isExhausted ? "EXHAUSTED" : "ACTIVE",
            deviceIdBinary,
          ]
        );
      }

      await connection.commit();
      return true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // Get device status and remaining time
  async getDeviceStatus(deviceId) {
    const connection = await db.getConnection();
    try {
      // Convert UUID to binary if needed
      const deviceIdBinary =
        typeof deviceId === "string"
          ? Buffer.from(deviceId.replace(/-/g, ""), "hex")
          : deviceId;

      // Get device data without locking (no FOR UPDATE needed for read-only)
      const query = `
        SELECT 
          mac_address,
          initial_time_seconds,
          time_consumed_seconds,
          last_active_start_time,
          status,
          GREATEST(0, initial_time_seconds - time_consumed_seconds) as remaining_seconds,
          CASE 
            WHEN status = 'ACTIVE' AND last_active_start_time IS NOT NULL 
            THEN TIMESTAMPDIFF(SECOND, last_active_start_time, NOW())
            ELSE 0 
          END as current_session_time,
          UNIX_TIMESTAMP(last_active_start_time) as session_start_timestamp
        FROM devices 
        WHERE id = ?`;

      const [rows] = await connection.execute(query, [deviceIdBinary]);

      if (!rows[0]) {
        return null;
      }

      const device = rows[0];

      // Calculate remaining time including current session
      if (device.status === "ACTIVE" && device.last_active_start_time) {
        // Calculate actual consumed time including current session
        const totalConsumedTime =
          device.time_consumed_seconds + device.current_session_time;
        device.remaining_seconds = Math.max(
          0,
          device.initial_time_seconds - totalConsumedTime
        );

        // If time is exhausted, update status but don't lock the record
        if (device.remaining_seconds <= 0) {
          device.status = "EXHAUSTED";
          device.time_consumed_seconds = device.initial_time_seconds;
          device.current_session_time = 0;
          device.last_active_start_time = null;

          // Async update without waiting
          this.updateDeviceStatus(deviceIdBinary, "EXHAUSTED").catch((err) =>
            console.error("Error updating exhausted status:", err)
          );
        }
      }

      // Add nextUpdateDue to help client optimize polling
      device.nextUpdateDue =
        device.status === "ACTIVE"
          ? Date.now() +
            Math.min(10000, Math.max(1000, device.remaining_seconds * 100))
          : Date.now() + 30000; // 30 seconds if not active

      return {
        ...device,
        _meta: {
          timestamp: Date.now(),
          nextPoll: device.nextUpdateDue,
        },
      };
    } catch (error) {
      console.error("Error getting device status:", error);
      throw error;
    } finally {
      connection.release();
    }
  }

  // Helper method to update device status
  async updateDeviceStatus(deviceId, status) {
    const query = `
      UPDATE devices 
      SET status = ?
      WHERE id = ?`;

    await db.execute(query, [status, deviceId]);
  }

  // Initialize device session state on startup
  async initializeSession(deviceId) {
    // This behaves like startSession but doesn't check for other active sessions
    // since it's used on startup to establish initial state
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      const deviceIdBinary =
        typeof deviceId === "string"
          ? Buffer.from(deviceId.replace(/-/g, ""), "hex")
          : deviceId;

      // Get current device state
      const [devices] = await connection.execute(
        `SELECT status, initial_time_seconds, time_consumed_seconds
         FROM devices 
         WHERE id = ? 
         FOR UPDATE`,
        [deviceIdBinary]
      );

      if (!devices.length) {
        await connection.rollback();
        return { success: false, error: "device_not_found" };
      }

      const device = devices[0];

      // Only allow initialization if device has time available
      if (device.time_consumed_seconds >= device.initial_time_seconds) {
        await connection.rollback();
        return { success: false, error: "time_exhausted" };
      }

      // Update device state for initialization
      await connection.execute(
        `UPDATE devices 
         SET status = 'INACTIVE',
             last_active_start_time = NULL
         WHERE id = ?`,
        [deviceIdBinary]
      );

      await connection.commit();
      return {
        success: true,
        status: "INACTIVE",
        remainingTime:
          device.initial_time_seconds - device.time_consumed_seconds,
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // End a device session properly
  async endSession(deviceId) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      // Convert UUID to binary if it's a string
      const deviceIdBinary =
        typeof deviceId === "string"
          ? Buffer.from(deviceId.replace(/-/g, ""), "hex")
          : deviceId;

      // First get and lock the device record
      const [devices] = await connection.execute(
        `SELECT 
          initial_time_seconds,
          time_consumed_seconds,
          last_active_start_time,
          status
        FROM devices 
        WHERE id = ? 
        FOR UPDATE`,
        [deviceIdBinary]
      );

      if (!devices.length) {
        await connection.rollback();
        return false;
      }

      const device = devices[0];

      // Calculate final consumed time if session was active
      let finalConsumedTime = device.time_consumed_seconds;
      if (device.status === "ACTIVE" && device.last_active_start_time) {
        const elapsedSeconds = Math.floor(
          (Date.now() - device.last_active_start_time.getTime()) / 1000
        );
        finalConsumedTime += elapsedSeconds;
      }

      // Update the device record
      await connection.execute(
        `UPDATE devices 
         SET status = 'INACTIVE',
             time_consumed_seconds = ?,
             last_active_start_time = NULL
         WHERE id = ?`,
        [finalConsumedTime, deviceIdBinary]
      );

      await connection.commit();
      return {
        success: true,
        finalConsumedTime,
        remainingTime: Math.max(
          0,
          device.initial_time_seconds - finalConsumedTime
        ),
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}

module.exports = new DeviceService();

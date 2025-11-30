const express = require("express");
const router = express.Router();
const deviceService = require("../services/deviceService");
const auth = require("../middleware/auth");

// Register a new device
router.post("/register", auth.verifyToken, async (req, res) => {
  try {
    const { macAddress } = req.body;
    const customerId = req.user.id; // from auth middleware

    const deviceId = await deviceService.registerDevice(customerId, macAddress);
    res.json({ success: true, deviceId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get device status and remaining time
router.get("/:deviceId/status", auth.verifyToken, async (req, res) => {
  try {
    const deviceStatus = await deviceService.getDeviceStatus(
      req.params.deviceId
    );
    if (!deviceStatus) {
      return res.status(404).json({ error: "Device not found" });
    }
    res.json(deviceStatus);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Handle device session state
router.post(
  "/:deviceId/browser-session",
  auth.verifyToken,
  async (req, res) => {
    try {
      const { sessionId, action } = req.body;
      const deviceId = req.params.deviceId;
      const customerId = req.user.id_binary;

      if (!sessionId) {
        return res.status(400).json({ error: "Session ID is required" });
      }

      const deviceService = require("../services/deviceService");

      if (action === "end") {
        // End session
        const result = await deviceService.endSession(deviceId);
        return res.json({ success: result.success });
      }

      // Get current status
      const deviceStatus = await deviceService.getDeviceStatus(deviceId);

      if (action === "check") {
        // Just return current status
        return res.json({
          success: true,
          isOwner: true,
          status: deviceStatus.status,
          remainingSeconds: deviceStatus.remaining_seconds,
          sessionStartTime: deviceStatus.last_active_start_time,
        });
      }

      // Handle session initialization
      if (action === "start") {
        const result = await deviceService.initializeSession(deviceId);
        if (!result.success) {
          return res.status(400).json({
            error:
              result.error === "device_not_found"
                ? "Device not found"
                : "Could not initialize session",
            code: result.error,
          });
        }
        return res.json({
          success: true,
          status: result.status,
          remainingTime: result.remainingTime,
        });
      }

      // All clear for other actions
      res.json({ success: true, isOwner: true });
    } catch (error) {
      console.error("Error managing device session:", error);
      res.status(500).json({ error: error.message });
    }
  }
);

router.post("/:deviceId/start", auth.verifyToken, async (req, res) => {
  try {
    const deviceId = req.params.deviceId;
    const customerId = req.user.id_binary; // From auth middleware

    // Start the device session
    const result = await deviceService.startSession(deviceId, customerId);

    if (!result.success) {
      if (result.error === "active_session_exists") {
        return res.status(409).json({
          error: "Another device is already active",
          activeDevice: result.activeDevice,
          code: "ACTIVE_SESSION_EXISTS",
        });
      }
      return res.status(400).json({ error: "Could not start session" });
    }

    // Get current device status after starting session
    const deviceStatus = await deviceService.getDeviceStatus(deviceId);

    res.json({
      success: true,
      status: deviceStatus.status,
      remainingSeconds: deviceStatus.remaining_seconds,
      sessionStartTime: deviceStatus.last_active_start_time,
    });
  } catch (error) {
    console.error("Error in start session route:", error);
    res.status(500).json({ error: error.message });
  }
});

// Update consumed time
router.post("/:deviceId/update-time", auth.verifyToken, async (req, res) => {
  try {
    const success = await deviceService.updateConsumedTime(req.params.deviceId);
    if (!success) {
      return res.status(400).json({ error: "Could not update time" });
    }

    // Get updated status after time update
    const deviceStatus = await deviceService.getDeviceStatus(
      req.params.deviceId
    );
    res.json(deviceStatus);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// End a device session
router.post("/:deviceId/end-session", auth.verifyToken, async (req, res) => {
  try {
    const result = await deviceService.endSession(req.params.deviceId);
    if (!result.success) {
      return res.status(400).json({ error: "Could not end session" });
    }

    res.json({
      success: true,
      finalConsumedTime: result.finalConsumedTime,
      remainingTime: result.remainingTime,
    });
  } catch (error) {
    console.error("Error ending session:", error);
    res.status(500).json({ error: error.message });
  }
});

// Update device status
router.put("/:deviceId/status", auth.verifyToken, async (req, res) => {
  try {
    const { status } = req.body;
    const deviceId = req.params.deviceId;

    // Convert UUID to binary
    const dbService = require("../services/dbService");
    const deviceIdBinary = dbService.uuidToBinary(deviceId);

    if (!deviceIdBinary) {
      return res.status(400).json({ error: "Invalid device ID format" });
    }

    // Update the status
    const isActive = status === "ACTIVE";
    const success = await dbService.updateDeviceStatus(
      deviceIdBinary,
      isActive
    );

    if (!success) {
      return res.status(404).json({ error: "Device not found" });
    }

    res.json({
      success: true,
      status,
      message: `Device status updated to ${status}`,
    });
  } catch (error) {
    console.error("Error updating device status:", error);
    res.status(500).json({ error: error.message });
  }
});

// Get device purchase history and current balance
router.get(
  "/:deviceId/purchase-history",
  auth.verifyToken,
  async (req, res) => {
    try {
      const dbService = require("../services/dbService");
      const deviceId = req.params.deviceId;
      const deviceIdBinary = dbService.uuidToBinary(deviceId);

      if (!deviceIdBinary) {
        return res.status(400).json({ error: "Invalid device ID format" });
      }

      // Get both purchase history and current balance
      const [history, balance] = await Promise.all([
        dbService.getDevicePurchaseHistory(deviceIdBinary),
        dbService.getDeviceBalance(deviceIdBinary),
      ]);

      res.json({
        history,
        currentBalance: balance,
      });
    } catch (error) {
      console.error("Error fetching purchase history:", error);
      res.status(500).json({ error: error.message });
    }
  }
);

module.exports = router;

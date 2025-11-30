// /server/server.js

try {
  const express = require("express");
  const dotenv = require("dotenv");
  const cors = require("cors");

  // Load environment variables from .env file
  dotenv.config();

  // Import Route Files
  const authRoutes = require("./routes/authRoutes");
  const purchaseRoutes = require("./routes/purchaseRoutes");
  const deviceRoutes = require("./routes/deviceRoutes");
  const adminRoutes = require("./routes/adminRoutes"); // Will secure admin/manager endpoints
  const agentRoutes = require("./routes/agentRoutes"); // Agent management routes
  const logRoutes = require("./routes/logRoutes"); // Activity logging routes
  const testRoutes = require("./routes/testRoutes"); // Testing routes

  // Import Activity Logging Middleware
  const {
    logActivity,
    detectSuspiciousActivity,
  } = require("./middleware/activityLogger");
  const { smartLogActivity } = require("./middleware/smartActivityLogger");

  const app = express();

  // --- Middleware ---

  // 1. Enable CORS for frontend connection
  app.use(cors());

  // 2. Body parser for JSON requests
  app.use(express.json());

  // 3. Trust proxy for correct IP addresses
  app.set("trust proxy", true);

  // 4. Smart Activity Logging Middleware (before routes) - Only logs meaningful actions
  app.use(detectSuspiciousActivity());
  app.use(smartLogActivity());

  // 5. Simple logger middleware (optional but helpful)
  app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    next();
  });

  // --- Routes ---

  // Public and Customer routes
  app.use("/api/auth", authRoutes);
  app.use("/api/purchase", purchaseRoutes);
  app.use("/api/device", deviceRoutes);

  // Protected Admin/Manager routes
  app.use("/api/admin", adminRoutes);

  // Agent Management routes (Manager/Admin only)
  app.use("/api/agents", agentRoutes);

  // Activity Logging routes (Admin only)
  app.use("/api/logs", logRoutes);

  // --- Database Initialization ---
  const dbService = require("./services/dbService");
  const ActivityLogger = require("./services/activityLogger");

  // --- Server Start ---
  const PORT = process.env.PORT;

  // Initialize database before starting server
  async function startServer() {
    try {
      // Initialize database
      await dbService.initializeDatabase();

      // Test activity logging system
      await ActivityLogger.testLogging();

      // Start the server
      app
        .listen(PORT, () => {
          console.log(`✅ Server listening on port ${PORT}`);
        })
        .on("error", (err) => {
          if (err.code === "EADDRINUSE") {
            console.error(`❌ Port ${PORT} is already in use.`);
          } else {
            console.error("❌ Server startup failed:", err);
          }
          process.exit(1);
        });
    } catch (error) {
      console.error("❌ Failed to initialize database:", error);
      process.exit(1);
    }
  }

  // Start the server
  startServer();
} catch (error) {
  console.error("❌ Fatal error during server initialization:", error);
  process.exit(1); // Exit process on fatal error
}

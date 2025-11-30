const express = require("express");
const router = express.Router();
const agentController = require("../controllers/agentController");
const { verifyToken, isManager, isAdmin } = require("../middleware/auth");
// const { logActivity } = require("../middleware/activityLogger"); // Removed: using global smartLogActivity middleware
const { createValidationMiddleware } = require("../middleware/queryValidation");

/**
 * GET /api/agents
 * Get all agents (Manager/Admin only)
 */
router.get(
  "/",
  verifyToken,
  isManager,
  createValidationMiddleware("agents"),
  // logActivity, // Temporarily disabled to test
  agentController.getAllAgents
);

/**
 * GET /api/agents/:agentId
 * Get specific agent details (Manager/Admin only)
 */
router.get("/:agentId", verifyToken, isManager, agentController.getAgentById);

/**
 * POST /api/agents
 * Create new agent account (Manager/Admin only)
 */
router.post(
  "/",
  verifyToken,
  isManager,
  // logActivity, // Temporarily disabled to test
  agentController.createAgent
);

/**
 * PUT /api/agents/:agentId
 * Update agent account (Manager/Admin only)
 */
router.put(
  "/:agentId",
  (req, res, next) => {
    console.log(
      `🔍 [ROUTE] PUT /api/agents/${req.params.agentId} - Body:`,
      req.body
    );
    next();
  },
  verifyToken,
  isManager,
  // logActivity, // Temporarily disabled to test
  agentController.updateAgent
);

/**
 * PUT /api/agents/:agentId/status
 * Update agent status (suspend/activate) (Manager/Admin only)
 */
router.put(
  "/:agentId/status",
  (req, res, next) => {
    console.log(
      `🔍 [ROUTE] PUT /api/agents/${req.params.agentId}/status - Body:`,
      req.body
    );
    next();
  },
  verifyToken,
  isManager,
  // logActivity, // Temporarily disabled to test
  agentController.updateAgentStatus
);

/**
 * DELETE /api/agents/:agentId
 * Delete agent account (Manager/Admin only)
 */
router.delete(
  "/:agentId",
  verifyToken,
  isManager,
  // logActivity, // Temporarily disabled to test
  agentController.deleteAgent
);

/**
 * GET /api/agents/:agentId/activity
 * Get agent activity logs (Manager/Admin only)
 */
router.get(
  "/:agentId/activity",
  verifyToken,
  isManager,
  agentController.getAgentActivity
);

/**
 * GET /api/agents/:agentId/transactions
 * Get agent transaction history (Manager/Admin only)
 */
router.get(
  "/:agentId/transactions",
  verifyToken,
  isManager,
  agentController.getAgentTransactions
);

/**
 * GET /api/agents/activity/summary
 * Get agents activity summary for dashboard (Manager/Admin only)
 */
router.get(
  "/activity/summary",
  verifyToken,
  isManager,
  agentController.getAgentsActivitySummary
);

/**
 * POST /api/agents/:agentId/reset-password
 * Reset agent password (Manager/Admin only)
 */
router.post(
  "/:agentId/reset-password",
  verifyToken,
  isManager,
  agentController.resetAgentPassword
);

module.exports = router;

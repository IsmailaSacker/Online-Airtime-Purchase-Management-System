const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { v4: uuidv4 } = require("uuid");
const dbService = require("../services/dbService");
const ActivityLogger = require("../services/activityLogger");
const agentCache = require("../utils/agentCache");

/**
 * Agent Management Controller
 * Handles agent CRUD operations, activity tracking, and supervision for managers
 */

/**
 * GET /api/agents
 * Get all agents with optional filtering
 */
const getAllAgents = async (req, res) => {
  console.log("🎯 getAllAgents function called!");
  const startTime = Date.now();
  try {
    console.log(
      "📋 Manager fetching all agents with validated params:",
      req.validatedQuery
    );

    const { status, search, limit, offset } = req.validatedQuery;

    console.log("🔍 getAllAgents: Starting execution with params:", {
      status,
      search,
      limit,
      offset,
    });

    // Check cache first (only for non-search queries to avoid stale results)
    if (!search || search.trim() === "") {
      const cachedResult = agentCache.get({ status, search, limit, offset });
      if (cachedResult) {
        console.log(
          `⚡ Returning cached agent data (${Date.now() - startTime}ms)`
        );
        return res.json({
          ...cachedResult,
          performance: {
            queryTimeMs: Date.now() - startTime,
            cached: true,
          },
        });
      }
    }

    // Optimize query with proper indexing hints and reduced data transfer
    let query = `
      SELECT 
        BIN_TO_UUID(id) as id,
        fullname as name, 
        email, 
        NULL as phone, 
        COALESCE(status, 'active') as status,
        is_agent,
        created_at,
        created_at as updated_at,
        NULL as last_login,
        0 as login_count
      FROM users 
      WHERE is_agent = 1
    `;

    const params = [];

    // Add status filter
    if (status && status !== "all") {
      query += " AND status = ?";
      params.push(status);
    }

    // Add search filter with optimized LIKE queries
    if (search) {
      query += " AND (fullname LIKE ? OR email LIKE ?)";
      const searchTerm = `%${search}%`;
      params.push(searchTerm, searchTerm);
    }

    query += " ORDER BY created_at DESC LIMIT ? OFFSET ?";
    params.push(limit, offset);

    console.log("🔍 getAllAgents: About to execute database queries...");
    console.log("🔍 Query:", query);
    console.log("🔍 Params:", params);

    // Execute main query and count query in parallel for better performance
    const [agentsPromise, countPromise] = await Promise.allSettled([
      dbService.pool.query(query, params),
      (async () => {
        // Optimized count query - use covering index when possible
        let countQuery = `
          SELECT COUNT(*) as total 
          FROM users 
          WHERE is_agent = 1
        `;
        const countParams = [];

        if (status && status !== "all") {
          countQuery += " AND status = ?";
          countParams.push(status);
        }

        if (search) {
          countQuery += " AND (fullname LIKE ? OR email LIKE ?)";
          const searchTerm = `%${search}%`;
          countParams.push(searchTerm, searchTerm);
        }

        return await dbService.pool.query(countQuery, countParams);
      })(),
    ]);

    console.log("🔍 getAllAgents: Database queries completed");

    // Handle results
    if (agentsPromise.status === "rejected") {
      console.error("❌ Agents query failed:", agentsPromise.reason);
      throw agentsPromise.reason;
    }
    if (countPromise.status === "rejected") {
      console.error("❌ Count query failed:", countPromise.reason);
      throw countPromise.reason;
    }

    console.log("🔍 getAllAgents: Extracting results...");
    const [agents] = agentsPromise.value;
    const [countResult] = countPromise.value;
    const total = countResult[0].total;
    const endTime = Date.now();
    const queryTime = endTime - startTime;

    // Log performance metrics
    console.log(
      `⚡ Agent query completed in ${queryTime}ms (${agents.length} agents, ${total} total)`
    );

    // Warn on slow queries
    if (queryTime > 1000) {
      console.warn(
        `🐌 Slow agent query detected: ${queryTime}ms - Consider adding database indexes`
      );
    }

    const responseData = {
      success: true,
      data: agents,
      pagination: {
        total,
        limit,
        offset,
        totalPages: Math.ceil(total / limit),
      },
      performance: {
        queryTimeMs: queryTime,
        cached: false,
      },
    };

    // Cache the result (only for non-search queries)
    if (!search || search.trim() === "") {
      agentCache.set({ status, search, limit, offset }, responseData);
    }

    // Async logging to avoid blocking response
    setImmediate(async () => {
      try {
        await ActivityLogger.logActivity({
          userId: req.user.id,
          userType: req.userType,
          userPhone: req.user.phone,
          userRole: req.userRole,
          activityType: "agent_management",
          activityCategory: "admin",
          action: "view_all_agents",
          req,
          responseStatus: 200,
          responseMessage: "Agent list retrieved successfully",
          metadata: {
            totalAgents: agents.length,
            filters: { status, search, limit, offset },
            queryTimeMs: queryTime,
          },
        });
      } catch (logError) {
        console.error(
          "Activity logging failed (non-blocking):",
          logError.message
        );
      }
    });

    res.json(responseData);
  } catch (error) {
    console.error("❌ Error fetching agents:", error);
    console.error("❌ Error stack:", error.stack);

    await ActivityLogger.logActivity({
      userId: req.user?.id,
      userType: req.userType || "unknown",
      activityType: "agent_management",
      activityCategory: "admin",
      action: "view_all_agents_failed",
      req,
      responseStatus: 500,
      responseMessage: "Failed to fetch agents",
      riskLevel: "medium",
      metadata: { error: error.message },
    });

    res.status(500).json({
      success: false,
      message: "Error fetching agents",
      error: error.message,
    });
  }
};

/**
 * GET /api/agents/:agentId
 * Get specific agent details
 */
const getAgentById = async (req, res) => {
  try {
    const { agentId } = req.params;

    const [agents] = await dbService.pool.query(
      `SELECT 
        BIN_TO_UUID(id) as id,
        fullname as name, 
        email, 
        NULL as phone, 
        COALESCE(status, 'active') as status,
        is_agent,
        created_at,
        created_at as updated_at,
        NULL as last_login,
        0 as login_count
       FROM users 
       WHERE id = UUID_TO_BIN(?) AND is_agent = 1`,
      [agentId]
    );

    if (agents.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Agent not found",
      });
    }

    await ActivityLogger.logActivity({
      userId: req.user.id,
      userType: req.userType,
      userPhone: req.user.phone,
      userRole: req.userRole,
      activityType: "agent_management",
      activityCategory: "admin",
      action: "view_agent_details",
      resourceType: "agent",
      resourceId: agentId,
      req,
      responseStatus: 200,
      responseMessage: "Agent details retrieved successfully",
    });

    res.json({
      success: true,
      data: agents[0],
    });
  } catch (error) {
    console.error("❌ Error fetching agent:", error);

    await ActivityLogger.logActivity({
      userId: req.user?.id,
      userType: req.userType || "unknown",
      activityType: "agent_management",
      activityCategory: "admin",
      action: "view_agent_details_failed",
      resourceType: "agent",
      resourceId: req.params.agentId,
      req,
      responseStatus: 500,
      responseMessage: "Failed to fetch agent details",
      riskLevel: "medium",
      metadata: { error: error.message },
    });

    res.status(500).json({
      success: false,
      message: "Error fetching agent",
      error: error.message,
    });
  }
};

/**
 * POST /api/agents
 * Create new agent account
 */
const createAgent = async (req, res) => {
  try {
    const { name, email, password, initialStatus = "active" } = req.body;

    // Validate required fields (phone is optional since users table doesn't have it)
    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email, and password are required",
      });
    }

    // Check if email already exists
    const [existingUsers] = await dbService.pool.query(
      "SELECT email FROM users WHERE email = ?",
      [email]
    );

    if (existingUsers.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Agent with this email already exists",
      });
    }

    // Hash password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Generate UUID for new agent
    const agentId = uuidv4();

    // Insert new agent
    await dbService.pool.query(
      `INSERT INTO users 
       (id, fullname, email, password_hash, is_agent, is_manager, is_admin, created_at) 
       VALUES (UUID_TO_BIN(?), ?, ?, ?, 1, 0, 0, NOW())`,
      [agentId, name, email, hashedPassword]
    );

    await ActivityLogger.logActivity({
      userId: req.user.id,
      userType: req.userType,
      userPhone: req.user.phone,
      userRole: req.userRole,
      activityType: "agent_management",
      activityCategory: "admin",
      action: "create_agent",
      resourceType: "agent",
      resourceId: agentId,
      req,
      responseStatus: 201,
      responseMessage: "Agent created successfully",
      riskLevel: "medium",
      metadata: {
        agentName: name,
        agentEmail: email,
        agentEmail: email,
        initialStatus,
        createdBy: req.user.name,
      },
    });

    // Clear cache since new agent was created
    agentCache.clearRelated();

    res.status(201).json({
      success: true,
      message: "Agent created successfully",
      data: {
        id: agentId,
        name,
        email,
        phone: null,
        status: "active",
      },
    });
  } catch (error) {
    console.error("❌ Error creating agent:", error);

    await ActivityLogger.logActivity({
      userId: req.user?.id,
      userType: req.userType || "unknown",
      activityType: "agent_management",
      activityCategory: "admin",
      action: "create_agent_failed",
      req,
      responseStatus: 500,
      responseMessage: "Failed to create agent",
      riskLevel: "high",
      metadata: {
        error: error.message,
        attemptedData: req.body,
      },
    });

    res.status(500).json({
      success: false,
      message: "Error creating agent",
      error: error.message,
    });
  }
};

/**
 * PUT /api/agents/:agentId
 * Update agent account details
 */
const updateAgent = async (req, res) => {
  console.log(
    "[updateAgent] Function called with params:",
    req.params,
    "body:",
    req.body
  );
  try {
    const { agentId } = req.params;
    const { name, email } = req.body;

    console.log("[updateAgent] Starting agent update:", {
      agentId,
      name,
      email,
    });

    // Check if agent exists
    const [existingAgent] = await dbService.pool.query(
      "SELECT BIN_TO_UUID(id) as id, fullname as name, email FROM users WHERE id = UUID_TO_BIN(?) AND is_agent = 1",
      [agentId]
    );

    if (existingAgent.length === 0) {
      console.log("[updateAgent] Agent not found:", agentId);
      return res.status(404).json({
        success: false,
        message: "Agent not found",
      });
    }

    // Check for duplicate email (excluding current agent)
    if (email && email !== existingAgent[0].email) {
      const [duplicates] = await dbService.pool.query(
        "SELECT email FROM users WHERE email = ? AND id != UUID_TO_BIN(?) AND is_agent = 1",
        [email, agentId]
      );

      if (duplicates.length > 0) {
        console.log("[updateAgent] Duplicate email found:", email);
        return res.status(400).json({
          success: false,
          message: "Another agent with this email already exists",
        });
      }
    }

    // Build update query dynamically
    const updates = [];
    const params = [];

    if (name) {
      updates.push("fullname = ?");
      params.push(name);
    }
    if (email) {
      updates.push("email = ?");
      params.push(email);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid fields to update",
      });
    }

    // Build the final query and parameters
    const updateFields = updates.join(", ");
    const finalQuery = `UPDATE users SET ${updateFields} WHERE id = UUID_TO_BIN(?)`;

    // Add the agentId as the last parameter
    const queryParams = [...params, agentId];

    console.log(
      "[updateAgent] Executing update query:",
      finalQuery,
      "params:",
      queryParams
    );

    await dbService.pool.query(finalQuery, queryParams);

    console.log("[updateAgent] Agent updated successfully");

    await ActivityLogger.logActivity({
      userId: req.user.id,
      userType: req.userType,
      userPhone: req.user.phone,
      userRole: req.userRole,
      activityType: "agent_management",
      activityCategory: "admin",
      action: "update_agent",
      resourceType: "agent",
      resourceId: agentId,
      req,
      responseStatus: 200,
      responseMessage: "Agent updated successfully",
      riskLevel: "medium",
      metadata: {
        previousData: existingAgent[0],
        updatedFields: { name, email },
        updatedBy: req.user.name,
      },
    });

    // Clear cache since agent data was modified
    agentCache.clearRelated(agentId);

    res.json({
      success: true,
      message: "Agent updated successfully",
    });
  } catch (error) {
    console.error("❌ Error updating agent:", error);

    await ActivityLogger.logActivity({
      userId: req.user?.id,
      userType: req.userType || "unknown",
      activityType: "agent_management",
      activityCategory: "admin",
      action: "update_agent_failed",
      resourceType: "agent",
      resourceId: req.params.agentId,
      req,
      responseStatus: 500,
      responseMessage: "Failed to update agent",
      riskLevel: "high",
      metadata: { error: error.message },
    });

    res.status(500).json({
      success: false,
      message: "Error updating agent",
      error: error.message,
    });
  }
};

/**
 * PUT /api/agents/:agentId/status
 * Update agent status (suspend/activate)
 */
const updateAgentStatus = async (req, res) => {
  console.log(
    "[updateAgentStatus] Function called with params:",
    req.params,
    "body:",
    req.body
  );
  try {
    const { agentId } = req.params;
    const { status, reason } = req.body;

    const validStatuses = ["active", "suspended", "inactive"];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status. Must be: active, suspended, or inactive",
      });
    }

    // Get current agent data
    const [existingAgent] = await dbService.pool.query(
      "SELECT BIN_TO_UUID(id) as id, fullname as name, email, COALESCE(status, 'active') as status FROM users WHERE id = UUID_TO_BIN(?) AND is_agent = 1",
      [agentId]
    );

    if (existingAgent.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Agent not found",
      });
    }

    const previousStatus = existingAgent[0].status;

    // Check if status column exists, add if it doesn't
    try {
      const [columns] = await dbService.pool.query(
        "SHOW COLUMNS FROM users LIKE 'status'"
      );
      if (columns.length === 0) {
        await dbService.pool.query(
          "ALTER TABLE users ADD COLUMN status ENUM('active', 'suspended', 'inactive') DEFAULT 'active'"
        );
        console.log("Status column added to users table");
      }
    } catch (error) {
      console.log("Error checking/adding status column:", error.message);
      // Continue anyway, might work without the column check
    }

    // Update agent status
    await dbService.pool.query(
      "UPDATE users SET status = ? WHERE id = UUID_TO_BIN(?)",
      [status, agentId]
    );

    console.log(
      `Status updated for agent ${agentId}: ${previousStatus} -> ${status}`
    );

    const actionType =
      status === "suspended"
        ? "suspend_agent"
        : status === "active"
        ? "activate_agent"
        : "deactivate_agent";

    const riskLevel = status === "suspended" ? "high" : "medium";

    await ActivityLogger.logActivity({
      userId: req.user.id,
      userType: req.userType,
      userPhone: req.user.phone,
      userRole: req.userRole,
      activityType: "agent_management",
      activityCategory: "admin",
      action: actionType,
      resourceType: "agent",
      resourceId: agentId,
      req,
      responseStatus: 200,
      responseMessage: `Agent ${status} successfully`,
      riskLevel,
      metadata: {
        agentName: existingAgent[0].name,
        agentEmail: existingAgent[0].email,
        previousStatus,
        newStatus: status,
        reason,
        updatedBy: req.user.name,
      },
    });

    // Clear cache since agent status was modified
    agentCache.clearRelated(agentId);

    res.json({
      success: true,
      message: `Agent ${status} successfully`,
    });
  } catch (error) {
    console.error("❌ Error updating agent status:", error);

    await ActivityLogger.logActivity({
      userId: req.user?.id,
      userType: req.userType || "unknown",
      activityType: "agent_management",
      activityCategory: "admin",
      action: "update_agent_status_failed",
      resourceType: "agent",
      resourceId: req.params.agentId,
      req,
      responseStatus: 500,
      responseMessage: "Failed to update agent status",
      riskLevel: "high",
      metadata: { error: error.message },
    });

    res.status(500).json({
      success: false,
      message: "Error updating agent status",
      error: error.message,
    });
  }
};

/**
 * DELETE /api/agents/:agentId
 * Delete agent account (soft delete by setting status)
 */
const deleteAgent = async (req, res) => {
  try {
    const { agentId } = req.params;
    const { reason, confirmEmail } = req.body;

    // Get agent data before deletion
    const [existingAgent] = await dbService.pool.query(
      "SELECT BIN_TO_UUID(id) as id, fullname as name, email FROM users WHERE id = UUID_TO_BIN(?) AND is_agent = 1",
      [agentId]
    );

    if (existingAgent.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Agent not found",
      });
    }

    // Verify confirmation email matches
    if (confirmEmail !== existingAgent[0].email) {
      return res.status(400).json({
        success: false,
        message: "Confirmation email does not match agent email",
      });
    }

    // Soft delete - set is_agent to 0 and update email to mark as deleted
    await dbService.pool.query(
      `UPDATE users SET 
        is_agent = 0,
        email = CONCAT('deleted_', BIN_TO_UUID(id), '_', email)
       WHERE id = UUID_TO_BIN(?)`,
      [agentId]
    );

    await ActivityLogger.logActivity({
      userId: req.user.id,
      userType: req.userType,
      userPhone: req.user.phone,
      userRole: req.userRole,
      activityType: "agent_management",
      activityCategory: "admin",
      action: "delete_agent",
      resourceType: "agent",
      resourceId: agentId,
      req,
      responseStatus: 200,
      responseMessage: "Agent deleted successfully",
      riskLevel: "high",
      metadata: {
        deletedAgentName: existingAgent[0].name,
        deletedAgentEmail: existingAgent[0].email,
        reason,
        confirmEmail,
        deletedBy: req.user.name,
      },
    });

    // Clear cache since agent was deleted
    agentCache.clearRelated(agentId);

    res.json({
      success: true,
      message: "Agent deleted successfully",
    });
  } catch (error) {
    console.error("❌ Error deleting agent:", error);

    await ActivityLogger.logActivity({
      userId: req.user?.id,
      userType: req.userType || "unknown",
      activityType: "agent_management",
      activityCategory: "admin",
      action: "delete_agent_failed",
      resourceType: "agent",
      resourceId: req.params.agentId,
      req,
      responseStatus: 500,
      responseMessage: "Failed to delete agent",
      riskLevel: "high",
      metadata: { error: error.message },
    });

    res.status(500).json({
      success: false,
      message: "Error deleting agent",
      error: error.message,
    });
  }
};

/**
 * GET /api/agents/:agentId/activity
 * Get agent activity logs
 */
const getAgentActivity = async (req, res) => {
  try {
    const { agentId } = req.params;
    const { days = 30, limit = 100 } = req.query;

    // Verify agent exists
    const [agent] = await dbService.pool.query(
      "SELECT BIN_TO_UUID(id) as id, fullname as name FROM users WHERE id = UUID_TO_BIN(?) AND is_agent = 1",
      [agentId]
    );

    if (agent.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Agent not found",
      });
    }

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const logs = await ActivityLogger.getActivityLogs({
      userId: agentId,
      startDate: startDate.toISOString(),
      limit: parseInt(limit),
      includeTotal: true,
    });

    await ActivityLogger.logActivity({
      userId: req.user.id,
      userType: req.userType,
      userPhone: req.user.phone,
      userRole: req.userRole,
      activityType: "agent_management",
      activityCategory: "admin",
      action: "view_agent_activity",
      resourceType: "agent",
      resourceId: agentId,
      req,
      responseStatus: 200,
      responseMessage: "Agent activity retrieved successfully",
      metadata: {
        agentName: agent[0].name,
        days: parseInt(days),
        activitiesReturned: logs.data ? logs.data.length : logs.length,
      },
    });

    res.json({
      success: true,
      data: {
        agent: agent[0],
        period: `${days} days`,
        activities: logs.data || logs,
        total: logs.total || (logs.data ? logs.data.length : logs.length),
      },
    });
  } catch (error) {
    console.error("❌ Error fetching agent activity:", error);

    await ActivityLogger.logActivity({
      userId: req.user?.id,
      userType: req.userType || "unknown",
      activityType: "agent_management",
      activityCategory: "admin",
      action: "view_agent_activity_failed",
      resourceType: "agent",
      resourceId: req.params.agentId,
      req,
      responseStatus: 500,
      responseMessage: "Failed to fetch agent activity",
      riskLevel: "medium",
      metadata: { error: error.message },
    });

    res.status(500).json({
      success: false,
      message: "Error fetching agent activity",
      error: error.message,
    });
  }
};

/**
 * GET /api/agents/:agentId/transactions
 * Get agent transaction history
 */
const getAgentTransactions = async (req, res) => {
  try {
    const { agentId } = req.params;
    const { days = 30, limit = 100, offset = 0 } = req.query;

    // Verify agent exists
    const [agent] = await dbService.pool.query(
      "SELECT BIN_TO_UUID(id) as id, fullname as name FROM users WHERE id = UUID_TO_BIN(?) AND is_agent = 1",
      [agentId]
    );

    if (agent.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Agent not found",
      });
    }

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    // Get transactions (you may need to adjust this based on your transaction table structure)
    const [transactions] = await dbService.pool.query(
      `SELECT 
        BIN_TO_UUID(id) as id,
        BIN_TO_UUID(customer_id) as customer_id,
        amount,
        status,
        transaction_type,
        created_at,
        updated_at
       FROM transactions 
       WHERE agent_id = UUID_TO_BIN(?) 
         AND created_at >= ?
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [agentId, startDate, parseInt(limit), parseInt(offset)]
    );

    // Get total count
    const [countResult] = await dbService.pool.query(
      "SELECT COUNT(*) as total FROM transactions WHERE agent_id = UUID_TO_BIN(?) AND created_at >= ?",
      [agentId, startDate]
    );

    const total = countResult[0].total;

    await ActivityLogger.logActivity({
      userId: req.user.id,
      userType: req.userType,
      userPhone: req.user.phone,
      userRole: req.userRole,
      activityType: "agent_management",
      activityCategory: "admin",
      action: "view_agent_transactions",
      resourceType: "agent",
      resourceId: agentId,
      req,
      responseStatus: 200,
      responseMessage: "Agent transactions retrieved successfully",
      metadata: {
        agentName: agent[0].name,
        days: parseInt(days),
        transactionsReturned: transactions.length,
      },
    });

    res.json({
      success: true,
      data: {
        agent: agent[0],
        period: `${days} days`,
        transactions,
        pagination: {
          total,
          limit: parseInt(limit),
          offset: parseInt(offset),
          totalPages: Math.ceil(total / parseInt(limit)),
        },
      },
    });
  } catch (error) {
    console.error("❌ Error fetching agent transactions:", error);

    await ActivityLogger.logActivity({
      userId: req.user?.id,
      userType: req.userType || "unknown",
      activityType: "agent_management",
      activityCategory: "admin",
      action: "view_agent_transactions_failed",
      resourceType: "agent",
      resourceId: req.params.agentId,
      req,
      responseStatus: 500,
      responseMessage: "Failed to fetch agent transactions",
      riskLevel: "medium",
      metadata: { error: error.message },
    });

    res.status(500).json({
      success: false,
      message: "Error fetching agent transactions",
      error: error.message,
    });
  }
};

/**
 * GET /api/agents/activity/summary
 * Get agents activity summary for dashboard
 */
const getAgentsActivitySummary = async (req, res) => {
  try {
    const { days = 7 } = req.query;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    // Get activity summary for all agents
    const summary = await ActivityLogger.getActivityLogs({
      userType: "agent",
      startDate: startDate.toISOString(),
      limit: 1000,
      includeTotal: true,
    });

    // Group activities by agent
    const agentActivities = (summary.data || summary).reduce((acc, log) => {
      if (!acc[log.user_id]) {
        acc[log.user_id] = {
          userId: log.user_id,
          activities: [],
          totalActivities: 0,
          lastActivity: null,
        };
      }
      acc[log.user_id].activities.push(log);
      acc[log.user_id].totalActivities++;

      if (
        !acc[log.user_id].lastActivity ||
        new Date(log.created_at) > new Date(acc[log.user_id].lastActivity)
      ) {
        acc[log.user_id].lastActivity = log.created_at;
      }
      return acc;
    }, {});

    await ActivityLogger.logActivity({
      userId: req.user.id,
      userType: req.userType,
      userPhone: req.user.phone,
      userRole: req.userRole,
      activityType: "agent_management",
      activityCategory: "admin",
      action: "view_agents_activity_summary",
      req,
      responseStatus: 200,
      responseMessage: "Agents activity summary retrieved successfully",
      metadata: {
        days: parseInt(days),
        totalAgentsWithActivity: Object.keys(agentActivities).length,
      },
    });

    res.json({
      success: true,
      data: {
        period: `${days} days`,
        totalActivities:
          summary.total ||
          (summary.data ? summary.data.length : summary.length),
        agentActivities,
        summary: Object.values(agentActivities).map((agent) => ({
          userId: agent.userId,
          totalActivities: agent.totalActivities,
          lastActivity: agent.lastActivity,
        })),
      },
    });
  } catch (error) {
    console.error("❌ Error fetching agents activity summary:", error);

    await ActivityLogger.logActivity({
      userId: req.user?.id,
      userType: req.userType || "unknown",
      activityType: "agent_management",
      activityCategory: "admin",
      action: "view_agents_activity_summary_failed",
      req,
      responseStatus: 500,
      responseMessage: "Failed to fetch agents activity summary",
      riskLevel: "medium",
      metadata: { error: error.message },
    });

    res.status(500).json({
      success: false,
      message: "Error fetching agents activity summary",
      error: error.message,
    });
  }
};

/**
 * POST /api/agents/:agentId/reset-password
 * Reset agent password
 */
const resetAgentPassword = async (req, res) => {
  try {
    const { agentId } = req.params;
    const { newPassword, reason } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters long",
      });
    }

    // Verify agent exists
    const [agent] = await dbService.pool.query(
      "SELECT BIN_TO_UUID(id) as id, fullname as name, email FROM users WHERE id = UUID_TO_BIN(?) AND is_agent = 1",
      [agentId]
    );

    if (agent.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Agent not found",
      });
    }

    // Hash new password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

    // Update password
    await dbService.pool.query(
      "UPDATE users SET password_hash = ? WHERE id = UUID_TO_BIN(?)",
      [hashedPassword, agentId]
    );

    await ActivityLogger.logActivity({
      userId: req.user.id,
      userType: req.userType,
      userPhone: req.user.phone,
      userRole: req.userRole,
      activityType: "agent_management",
      activityCategory: "admin",
      action: "reset_agent_password",
      resourceType: "agent",
      resourceId: agentId,
      req,
      responseStatus: 200,
      responseMessage: "Agent password reset successfully",
      riskLevel: "high",
      metadata: {
        agentName: agent[0].name,
        agentEmail: agent[0].email,
        reason,
        resetBy: req.user.name,
      },
    });

    res.json({
      success: true,
      message: "Agent password reset successfully",
    });
  } catch (error) {
    console.error("❌ Error resetting agent password:", error);

    await ActivityLogger.logActivity({
      userId: req.user?.id,
      userType: req.userType || "unknown",
      activityType: "agent_management",
      activityCategory: "admin",
      action: "reset_agent_password_failed",
      resourceType: "agent",
      resourceId: req.params.agentId,
      req,
      responseStatus: 500,
      responseMessage: "Failed to reset agent password",
      riskLevel: "high",
      metadata: { error: error.message },
    });

    res.status(500).json({
      success: false,
      message: "Error resetting agent password",
      error: error.message,
    });
  }
};

module.exports = {
  getAllAgents,
  getAgentById,
  createAgent,
  updateAgent,
  updateAgentStatus,
  deleteAgent,
  getAgentActivity,
  getAgentTransactions,
  getAgentsActivitySummary,
  resetAgentPassword,
};

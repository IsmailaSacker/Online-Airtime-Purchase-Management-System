import React, { useState, useEffect, useCallback } from "react";
import axiosInstance from "../../api/axiosInstance";

const AgentManagement = () => {
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const [filters, setFilters] = useState({
    status: "all",
    search: "",
    limit: 20,
    offset: 0,
  });

  const [searchFilters, setSearchFilters] = useState({
    status: "all",
    search: "",
  });

  const [instantSearchEnabled, setInstantSearchEnabled] = useState(false);

  // Debounce timer for instant search
  const [debounceTimer, setDebounceTimer] = useState(null);

  const [pagination, setPagination] = useState({
    total: 0,
    totalPages: 0,
  });

  const [agentActivity, setAgentActivity] = useState([]);
  const [activityLoading, setActivityLoading] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    initialStatus: "active",
  });

  const [deleteConfirmation, setDeleteConfirmation] = useState({
    email: "",
    reason: "",
  });

  const fetchAgents = useCallback(
    async (isInitialLoad = false) => {
      try {
        // Avoid duplicate loading states and provide immediate feedback
        if (!loading || isInitialLoad) {
          setLoading(true);
        }
        setError("");

        const queryParams = new URLSearchParams();
        // Add filter fields explicitly and always include numeric limit & offset
        if (filters.status && filters.status !== "all") {
          queryParams.append("status", filters.status);
        }
        if (filters.search && filters.search !== "") {
          queryParams.append("search", filters.search);
        }
        // Ensure limit/offset are numbers and always sent (offset can be 0)
        const limit = Number(filters.limit) || 20;
        const offset = Number(filters.offset) || 0;
        queryParams.append("limit", String(limit));
        queryParams.append("offset", String(offset));

        console.log("🔍 Fetching agents with params:", queryParams.toString());
        const startTime = performance.now();

        // Add timeout to prevent hanging requests
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

        const response = await axiosInstance.get(
          `/agents?${queryParams.toString()}`,
          { signal: controller.signal }
        );

        clearTimeout(timeoutId);
        const endTime = performance.now();
        const loadTime = (endTime - startTime).toFixed(2);

        console.log(`✅ Agents fetched in ${loadTime}ms`);

        // Warn if query is taking too long
        if (loadTime > 2000) {
          console.warn(
            `⚠️ Slow query detected: ${loadTime}ms - Consider database optimization`
          );
        }

        if (response.data.success) {
          setAgents(response.data.data);
          setPagination(
            response.data.pagination || { total: 0, totalPages: 0 }
          );
        }
      } catch (err) {
        if (err.name === "AbortError") {
          console.error("❌ Request timeout - Agent fetch took too long");
          setError(
            "Request timeout - Please try again or contact support if this persists"
          );
        } else {
          console.error("❌ Error fetching agents:", err);
          setError(
            `Failed to fetch agents: ${
              err.response?.data?.message || err.message
            }`
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [filters, loading]
  );

  // Initial load with performance optimization
  useEffect(() => {
    console.log("🚀 AgentManagement component mounted - Starting initial load");
    const startTime = performance.now();

    fetchAgents(true).then(() => {
      const endTime = performance.now();
      console.log(
        `📊 Total component load time: ${(endTime - startTime).toFixed(2)}ms`
      );
    });
  }, [fetchAgents]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
    };
  }, [debounceTimer]);

  // Debug delete button state
  useEffect(() => {
    if (showDeleteModal && selectedAgent) {
      const emailMatch = deleteConfirmation.email === selectedAgent.email;
      const hasReason = !!deleteConfirmation.reason.trim();
      const buttonEnabled = !loading && emailMatch && hasReason;

      console.log("🚨 Delete button state:", {
        showDeleteModal,
        selectedAgent: selectedAgent,
        deleteConfirmation,
        emailMatch,
        hasReason,
        loading,
        buttonEnabled,
      });
    }
  }, [showDeleteModal, selectedAgent, deleteConfirmation, loading]);

  const handleSearchFiltersChange = (field, value) => {
    setSearchFilters((prev) => ({
      ...prev,
      [field]: value,
    }));

    // If instant search is enabled, debounce the search
    if (instantSearchEnabled && field === "search") {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }

      const timer = setTimeout(() => {
        setFilters((prev) => ({
          ...prev,
          search: value,
          offset: 0,
        }));
      }, 300); // 300ms delay

      setDebounceTimer(timer);
    }
  };

  const executeSearch = () => {
    // Provide immediate feedback by setting loading state
    setLoading(true);
    setError("");

    setFilters((prev) => ({
      ...prev,
      ...searchFilters,
      offset: 0, // Reset to first page when searching
    }));
  };

  const clearFilters = () => {
    const resetFilters = {
      status: "all",
      search: "",
    };
    setSearchFilters(resetFilters);
    setFilters((prev) => ({
      ...prev,
      ...resetFilters,
      offset: 0,
    }));
  };

  const handlePageChange = (direction) => {
    const limit = Number(filters.limit) || 20;
    const offset = Number(filters.offset) || 0;
    const newOffset =
      direction === "next" ? offset + limit : Math.max(0, offset - limit);

    setFilters((prev) => ({ ...prev, offset: newOffset }));
  };

  const handleCreateAgent = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);

      const response = await axiosInstance.post("/agents", formData);

      if (response.data.success) {
        setShowCreateModal(false);
        setFormData({
          name: "",
          email: "",
          password: "",
          initialStatus: "active",
        });
        fetchAgents();
        alert("Agent created successfully!");
      }
    } catch (err) {
      console.error("Error creating agent:", err);
      alert(err.response?.data?.message || "Failed to create agent");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateAgent = async (e) => {
    e.preventDefault();
    if (!selectedAgent) return;

    try {
      setLoading(true);

      const response = await axiosInstance.put(`/agents/${selectedAgent.id}`, {
        name: formData.name,
        email: formData.email,
      });

      if (response.data.success) {
        setShowEditModal(false);
        setSelectedAgent(null);
        fetchAgents();
        alert("Agent updated successfully!");
      }
    } catch (err) {
      console.error("Error updating agent:", err);
      alert(err.response?.data?.message || "Failed to update agent");
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (agent, newStatus) => {
    const reason = prompt(
      `Reason for changing ${agent.name}'s status to ${newStatus}:`
    );
    if (!reason) return;

    try {
      setLoading(true);

      const response = await axiosInstance.put(`/agents/${agent.id}/status`, {
        status: newStatus,
        reason,
      });

      if (response.data.success) {
        fetchAgents();
        alert(`Agent ${newStatus} successfully!`);
      }
    } catch (err) {
      console.error("Error updating agent status:", err);
      alert(err.response?.data?.message || "Failed to update agent status");
    } finally {
      setLoading(false);
    }
  };

  const fetchAgentActivity = async (agentId) => {
    try {
      setActivityLoading(true);
      const response = await axiosInstance.get(
        `/agents/${agentId}/activity?days=30`
      );

      if (response.data.success) {
        setAgentActivity(response.data.data.activities);
      }
    } catch (err) {
      console.error("Error fetching agent activity:", err);
      setAgentActivity([]);
    } finally {
      setActivityLoading(false);
    }
  };

  const handleViewActivity = (agent) => {
    setSelectedAgent(agent);
    setShowActivityModal(true);
    fetchAgentActivity(agent.id);
  };

  const handleEditAgent = (agent) => {
    setSelectedAgent(agent);
    setFormData({
      name: agent.name,
      email: agent.email,
      password: "",
    });
    setShowEditModal(true);
  };

  const handleDeleteAgent = async () => {
    if (!selectedAgent) return;

    try {
      setLoading(true);

      const response = await axiosInstance.delete(
        `/agents/${selectedAgent.id}`,
        {
          data: {
            confirmEmail: deleteConfirmation.email,
            reason: deleteConfirmation.reason,
          },
        }
      );

      if (response.data.success) {
        setShowDeleteModal(false);
        setSelectedAgent(null);
        setDeleteConfirmation({ email: "", reason: "" });
        fetchAgents();
        alert("Agent deleted successfully!");
      }
    } catch (err) {
      console.error("Error deleting agent:", err);
      alert(err.response?.data?.message || "Failed to delete agent");
    } finally {
      setLoading(false);
    }
  };

  const resetAgentPassword = async (agent) => {
    const newPassword = prompt(`Enter new password for ${agent.name}:`);
    if (!newPassword) return;

    const reason = prompt("Reason for password reset:");
    if (!reason) return;

    try {
      setLoading(true);

      const response = await axiosInstance.post(
        `/agents/${agent.id}/reset-password`,
        {
          newPassword,
          reason,
        }
      );

      if (response.data.success) {
        alert("Password reset successfully!");
      }
    } catch (err) {
      console.error("Error resetting password:", err);
      alert(err.response?.data?.message || "Failed to reset password");
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status) => {
    const colors = {
      active: "#28a745",
      suspended: "#dc3545",
      inactive: "#6c757d",
    };
    return colors[status] || "#6c757d";
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  return (
    <div className="staff-management">
      <h2>Agent Management</h2>
      <p>Manage all Agent accounts.</p>
      <hr />

      <button
        className="btn btn-primary mb-3"
        onClick={() => setShowCreateModal(true)}
        disabled={loading}
      >
        Add New Agent
      </button>

      {/* Filters */}
      <div className="table-responsive" style={{ marginBottom: "1.5rem" }}>
        <div
          style={{
            display: "flex",
            gap: "1rem",
            flexWrap: "wrap",
            alignItems: "center",
            marginBottom: "1rem",
          }}
        >
          <div className="form-group" style={{ minWidth: 180 }}>
            <label>Status:</label>
            <select
              value={searchFilters.status}
              onChange={(e) =>
                handleSearchFiltersChange("status", e.target.value)
              }
              className="form-control"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <div className="form-group" style={{ minWidth: 220 }}>
            <label>Search:</label>
            <input
              type="text"
              className="form-control"
              placeholder={
                instantSearchEnabled
                  ? "Type to search instantly..."
                  : "Search by name or email..."
              }
              value={searchFilters.search}
              onChange={(e) =>
                handleSearchFiltersChange("search", e.target.value)
              }
              style={{
                borderColor:
                  loading && instantSearchEnabled ? "#007bff" : "#ddd",
              }}
            />
            {loading && instantSearchEnabled && (
              <span className="instant-search-indicator">🔄</span>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <label style={{ fontWeight: 500, marginRight: 6 }}>
              <input
                type="checkbox"
                checked={instantSearchEnabled}
                onChange={(e) => setInstantSearchEnabled(e.target.checked)}
                style={{ marginRight: 4 }}
              />
              Instant Search
            </label>
            {!instantSearchEnabled && (
              <button
                className="btn btn-info"
                onClick={executeSearch}
                disabled={loading}
              >
                {loading ? "🔄 Searching..." : "Search"}
              </button>
            )}
            <button
              className="btn btn-secondary"
              onClick={clearFilters}
              disabled={loading}
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="table-responsive">
        {loading ? (
          <div className="loading">Loading agents...</div>
        ) : (
          <table className="table-auto">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Status</th>
                <th>Created</th>
                <th>Last Login</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {agents.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center">
                    No agents found.
                  </td>
                </tr>
              ) : (
                agents.map((agent) => (
                  <tr key={agent.id}>
                    <td>{agent.name}</td>
                    <td>{agent.email}</td>
                    <td>
                      <span className={`status-${agent.status?.toLowerCase()}`}>
                        {agent.status}
                      </span>
                    </td>
                    <td>{formatDate(agent.created_at)}</td>
                    <td>
                      {agent.last_login
                        ? formatDate(agent.last_login)
                        : "Never"}
                    </td>
                    <td>
                      <div
                        style={{
                          display: "flex",
                          gap: "0.5rem",
                          flexWrap: "wrap",
                        }}
                      >
                        <button
                          className="btn btn-info btn-sm"
                          onClick={() => handleViewActivity(agent)}
                          title="View Activity"
                        >
                          Activity
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleEditAgent(agent)}
                          title="Edit Agent"
                        >
                          Edit
                        </button>
                        {agent.status === "active" ? (
                          <button
                            className="btn btn-warning btn-sm"
                            onClick={() =>
                              handleStatusChange(agent, "suspended")
                            }
                            title="Suspend Agent"
                          >
                            Suspend
                          </button>
                        ) : agent.status === "suspended" ? (
                          <button
                            className="btn btn-success btn-sm"
                            onClick={() => handleStatusChange(agent, "active")}
                            title="Activate Agent"
                          >
                            Activate
                          </button>
                        ) : null}
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => resetAgentPassword(agent)}
                          title="Reset Password"
                        >
                          Reset PWD
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() => {
                            setSelectedAgent(agent);
                            setShowDeleteModal(true);
                          }}
                          title="Delete Agent"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      <div className="agent-pagination">
        <button
          onClick={() => handlePageChange("prev")}
          disabled={filters.offset <= 0 || loading}
        >
          ← Previous
        </button>
        <span>
          Page {Math.floor(filters.offset / filters.limit) + 1} of{" "}
          {pagination.totalPages}({pagination.total} total agents)
        </span>
        <button
          onClick={() => handlePageChange("next")}
          disabled={
            filters.offset + filters.limit >= pagination.total || loading
          }
        >
          Next →
        </button>
      </div>

      {/* Create Agent Modal */}
      {showCreateModal && (
        <div
          className="modal-overlay"
          onClick={() => setShowCreateModal(false)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Create New Agent</h3>
              <button onClick={() => setShowCreateModal(false)}>×</button>
            </div>
            <form onSubmit={handleCreateAgent} className="modal-body">
              <div className="form-group">
                <label>Name:</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                />
              </div>
              <div className="form-group">
                <label>Email:</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                />
              </div>
              <div className="form-group">
                <label>Password:</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={formData.password}
                  onChange={(e) =>
                    setFormData({ ...formData, password: e.target.value })
                  }
                />
              </div>
              <div className="form-group">
                <label>Initial Status:</label>
                <select
                  value={formData.initialStatus}
                  onChange={(e) =>
                    setFormData({ ...formData, initialStatus: e.target.value })
                  }
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div className="modal-footer">
                <button type="button" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </button>
                <button type="submit" disabled={loading}>
                  {loading ? "Creating..." : "Create Agent"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Agent Modal */}
      {showEditModal && selectedAgent && (
        <div className="modal-overlay" onClick={() => setShowEditModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Edit Agent: {selectedAgent.name}</h3>
              <button onClick={() => setShowEditModal(false)}>×</button>
            </div>
            <form onSubmit={handleUpdateAgent} className="modal-body">
              <div className="form-group">
                <label>Name:</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                />
              </div>
              <div className="form-group">
                <label>Email:</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                />
              </div>
              <div className="modal-footer">
                <button type="button" onClick={() => setShowEditModal(false)}>
                  Cancel
                </button>
                <button type="submit" disabled={loading}>
                  {loading ? "Updating..." : "Update Agent"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Agent Activity Modal */}
      {showActivityModal && selectedAgent && (
        <div
          className="modal-overlay"
          onClick={() => setShowActivityModal(false)}
        >
          <div
            className="modal modal-large"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>Activity for: {selectedAgent.name}</h3>
              <button onClick={() => setShowActivityModal(false)}>×</button>
            </div>
            <div className="modal-body">
              {activityLoading ? (
                <div className="loading">Loading activity...</div>
              ) : agentActivity.length === 0 ? (
                <div className="no-data">No activity found for this agent</div>
              ) : (
                <div className="activity-list">
                  {agentActivity.map((activity, index) => (
                    <div key={index} className="activity-item">
                      <div className="activity-header">
                        <span className="activity-action">
                          {activity.action}
                        </span>
                        <span className="activity-date">
                          {formatDate(activity.created_at)}
                        </span>
                      </div>
                      <div className="activity-details">
                        <p>
                          <strong>Category:</strong>{" "}
                          {activity.activity_category}
                        </p>
                        <p>
                          <strong>IP:</strong> {activity.ip_address}
                        </p>
                        {activity.request_url && (
                          <p>
                            <strong>URL:</strong> {activity.request_method}{" "}
                            {activity.request_url}
                          </p>
                        )}
                        {activity.response_message && (
                          <p>
                            <strong>Result:</strong> {activity.response_message}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Agent Modal */}
      {showDeleteModal && selectedAgent && (
        <div
          className="modal-overlay"
          onClick={() => setShowDeleteModal(false)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Delete Agent: {selectedAgent.name}</h3>
              <button onClick={() => setShowDeleteModal(false)}>×</button>
            </div>
            <div className="modal-body">
              {/* Debug info */}
              <div
                style={{
                  fontSize: "12px",
                  color: "#666",
                  marginBottom: "10px",
                }}
              >
                Debug: Email = "{selectedAgent.email}", Input = "
                {deleteConfirmation.email}", Reason = "
                {deleteConfirmation.reason}", Match ={" "}
                {deleteConfirmation.email === selectedAgent.email
                  ? "YES"
                  : "NO"}
              </div>
              <div className="warning">
                <p>
                  <strong>⚠️ Warning:</strong> This action cannot be undone!
                </p>
                <p>To confirm deletion, please:</p>
              </div>

              <div className="form-group">
                <label>Type the agent's email to confirm:</label>
                <input
                  type="email"
                  placeholder={selectedAgent.email}
                  value={deleteConfirmation.email}
                  onChange={(e) => {
                    const newEmail = e.target.value;
                    console.log("Delete email input changed:", {
                      newEmail,
                      selectedAgentEmail: selectedAgent.email,
                      match: newEmail === selectedAgent.email,
                    });
                    setDeleteConfirmation({
                      ...deleteConfirmation,
                      email: newEmail,
                    });
                  }}
                />
              </div>

              <div className="form-group">
                <label>Reason for deletion:</label>
                <textarea
                  required
                  placeholder="Explain why this agent is being deleted..."
                  value={deleteConfirmation.reason}
                  onChange={(e) => {
                    const newReason = e.target.value;
                    console.log("Delete reason input changed:", {
                      newReason,
                      trimmed: newReason.trim(),
                      hasReason: !!newReason.trim(),
                    });
                    setDeleteConfirmation({
                      ...deleteConfirmation,
                      reason: newReason,
                    });
                  }}
                />
              </div>

              <div className="modal-footer">
                <button onClick={() => setShowDeleteModal(false)}>
                  Cancel
                </button>
                <button
                  className="btn-danger"
                  onClick={handleDeleteAgent}
                  disabled={
                    loading ||
                    deleteConfirmation.email !== selectedAgent.email ||
                    !deleteConfirmation.reason.trim()
                  }
                >
                  {loading ? "Deleting..." : "Delete Agent"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        .agent-management {
          padding: 20px;
        }

        .agent-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 20px;
        }

        .agent-header h2 {
          margin: 0;
        }

        .agent-filters {
          display: flex;
          gap: 20px;
          margin-bottom: 20px;
          align-items: end;
        }

        .filter-group {
          display: flex;
          flex-direction: column;
        }

        .filter-actions {
          display: flex;
          gap: 10px;
          align-items: end;
        }

        .filter-group label {
          margin-bottom: 5px;
          font-weight: bold;
        }

        .filter-group input,
        .filter-group select {
          padding: 8px;
          border: 1px solid #ddd;
          border-radius: 4px;
        }

        .agent-table-container {
          overflow-x: auto;
          margin-bottom: 20px;
        }

        .agent-table {
          width: 100%;
          border-collapse: collapse;
          background: white;
          border-radius: 8px;
          overflow: hidden;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
        }

        .agent-table th,
        .agent-table td {
          padding: 12px;
          text-align: left;
          border-bottom: 1px solid #eee;
        }

        .agent-table th {
          background: #f8f9fa;
          font-weight: bold;
          color: #495057;
        }

        .agent-table tr:hover {
          background: #f8f9fa;
        }

        .status-badge {
          padding: 4px 8px;
          border-radius: 12px;
          color: white;
          font-size: 12px;
          font-weight: bold;
        }

        .actions {
          display: flex;
          gap: 5px;
          flex-wrap: wrap;
        }

        .btn {
          padding: 8px 16px;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          font-size: 14px;
          transition: background 0.2s;
        }

        .btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .btn-sm {
          padding: 4px 8px;
          font-size: 12px;
        }

        .btn-primary {
          background: #007bff;
          color: white;
        }
        .btn-primary:hover {
          background: #0056b3;
        }

        .btn-secondary {
          background: #6c757d;
          color: white;
        }
        .btn-secondary:hover {
          background: #545b62;
        }

        .btn-success {
          background: #28a745;
          color: white;
        }
        .btn-success:hover {
          background: #1e7e34;
        }

        .btn-warning {
          background: #ffc107;
          color: black;
        }
        .btn-warning:hover {
          background: #d39e00;
        }

        .btn-danger {
          background: #dc3545;
          color: white;
        }
        .btn-danger:hover {
          background: #bd2130;
        }

        .btn-info {
          background: #17a2b8;
          color: white;
        }
        .btn-info:hover {
          background: #117a8b;
        }

        .search-btn,
        .clear-btn {
          padding: 8px 16px;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          font-weight: bold;
          font-size: 14px;
          transition: background 0.2s;
        }

        .search-btn {
          background: #007bff;
          color: white;
        }

        .search-btn:hover:not(:disabled) {
          background: #0056b3;
        }

        .clear-btn {
          background: #6c757d;
          color: white;
        }

        .clear-btn:hover:not(:disabled) {
          background: #545b62;
        }

        .search-btn:disabled,
        .clear-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .agent-pagination {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 20px;
          margin-top: 20px;
        }

        .agent-pagination button {
          padding: 8px 16px;
          border: 1px solid #ddd;
          background: white;
          border-radius: 4px;
          cursor: pointer;
        }

        .agent-pagination button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .agent-pagination button:hover:not(:disabled) {
          background: #f8f9fa;
        }

        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.5);
          display: flex;
          justify-content: center;
          align-items: center;
          z-index: 1000;
        }

        .modal {
          background: white;
          border-radius: 8px;
          width: 90%;
          max-width: 500px;
          max-height: 80vh;
          overflow-y: auto;
          box-shadow: 0 4px 8px rgba(0, 0, 0, 0.2);
        }

        .modal-large {
          max-width: 800px;
        }

        .modal-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 20px;
          border-bottom: 1px solid #eee;
        }

        .modal-header h3 {
          margin: 0;
        }

        .modal-header button {
          background: none;
          border: none;
          font-size: 24px;
          cursor: pointer;
        }

        .modal-body {
          padding: 20px;
        }

        .form-group {
          margin-bottom: 15px;
        }

        .form-group label {
          display: block;
          margin-bottom: 5px;
          font-weight: bold;
        }

        .form-group input,
        .form-group select,
        .form-group textarea {
          width: 100%;
          padding: 8px;
          border: 1px solid #ddd;
          border-radius: 4px;
          box-sizing: border-box;
        }

        .form-group textarea {
          height: 80px;
          resize: vertical;
        }

        .modal-footer {
          display: flex;
          justify-content: flex-end;
          gap: 10px;
          margin-top: 20px;
        }

        .loading,
        .no-data {
          text-align: center;
          padding: 40px;
          color: #666;
        }

        .error-message {
          background: #f8d7da;
          color: #721c24;
          padding: 10px;
          border-radius: 4px;
          margin-bottom: 20px;
        }

        .warning {
          background: #fff3cd;
          border: 1px solid #ffeaa7;
          padding: 15px;
          border-radius: 4px;
          margin-bottom: 20px;
        }

        .warning p {
          margin: 5px 0;
        }

        .activity-list {
          max-height: 400px;
          overflow-y: auto;
        }

        .activity-item {
          border: 1px solid #eee;
          border-radius: 4px;
          padding: 15px;
          margin-bottom: 10px;
          background: #f8f9fa;
        }

        .activity-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 10px;
        }

        .activity-action {
          font-weight: bold;
          color: #007bff;
        }

        .activity-date {
          color: #666;
          font-size: 12px;
        }

        .activity-details p {
          margin: 5px 0;
          font-size: 14px;
        }

        .search-mode-toggle {
          display: flex;
          align-items: center;
          margin-right: 15px;
        }

        .search-mode-toggle label {
          display: flex;
          align-items: center;
          cursor: pointer;
          font-size: 14px;
          color: #666;
        }

        .search-mode-toggle input[type="checkbox"] {
          margin-right: 8px;
          transform: scale(1.1);
        }

        .toggle-label {
          user-select: none;
        }

        .filter-actions {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-top: 15px;
        }

        .search-btn:disabled,
        .clear-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .search-btn {
          background: #007bff;
          color: white;
          border: none;
          padding: 8px 16px;
          border-radius: 4px;
          cursor: pointer;
          font-weight: 500;
          transition: background-color 0.2s;
        }

        .search-btn:hover:not(:disabled) {
          background: #0056b3;
        }

        .clear-btn {
          background: #6c757d;
          color: white;
          border: none;
          padding: 8px 16px;
          border-radius: 4px;
          cursor: pointer;
          font-weight: 500;
          transition: background-color 0.2s;
        }

        .clear-btn:hover:not(:disabled) {
          background: #545b62;
        }

        .instant-search-indicator {
          margin-left: 8px;
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }

        .filter-group {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }

        .filter-group label {
          font-weight: 500;
          color: #333;
        }
      `}</style>
    </div>
  );
};

export default AgentManagement;

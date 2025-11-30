// /client/src/components/Admin/CustomerList.js

import React, { useState, useEffect } from "react";
import axiosInstance from "../../api/axiosInstance";

function CustomerList({ userRole }) {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState({
    isOpen: false,
    customerId: null,
    phoneNumber: "",
    hours: 0,
  });
  const [historyModal, setHistoryModal] = useState({
    isOpen: false,
    customerId: null,
    phoneNumber: "",
    history: [],
    loading: false,
  });
  const [usageStatsModal, setUsageStatsModal] = useState({
    isOpen: false,
    customerId: null,
    phoneNumber: "",
    stats: null,
    loading: false,
  });
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    customerId: null,
    phoneNumber: "",
    reason: "",
  });
  const [suspendModal, setSuspendModal] = useState({
    isOpen: false,
    customerId: null,
    phoneNumber: "",
    currentStatus: "active",
    action: "suspend", // "suspend" or "reactivate"
    reason: "",
  });

  const hasFrontlineAccess = ["admin", "manager", "agent"].includes(userRole);
  const isAdmin = userRole === "admin";

  useEffect(() => {
    if (hasFrontlineAccess) {
      fetchCustomers();
    } else {
      setLoading(false);
      setError("Unauthorized access.");
    }
  }, [hasFrontlineAccess]);

  const fetchCustomers = async () => {
    setLoading(true);
    setError("");
    try {
      // Endpoint: GET /api/admin/customers
      const response = await axiosInstance.get("/admin/customers");
      setCustomers(response.data);
      setLoading(false);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to fetch customer data.");
      setLoading(false);
    }
  };

  const openAllocationModal = (customer) => {
    setModal({
      isOpen: true,
      customerId: customer.customer_id,
      phoneNumber: customer.phone_number,
      hours: 1, // Default to 1 hour
    });
  };

  const openHistoryModal = async (customer) => {
    setHistoryModal({
      isOpen: true,
      customerId: customer.customer_id,
      phoneNumber: customer.phone_number,
      history: [],
      loading: true,
    });

    try {
      const response = await axiosInstance.get(
        `/admin/customers/${customer.customer_id}/history`
      );
      setHistoryModal((prev) => ({
        ...prev,
        history: response.data.history || [],
        loading: false,
      }));
    } catch (err) {
      console.error("Error fetching customer history:", err);
      setHistoryModal((prev) => ({
        ...prev,
        history: [],
        loading: false,
      }));
      alert(
        "Failed to load customer history: " +
          (err.response?.data?.message || "Unknown error")
      );
    }
  };

  const openUsageStatsModal = async (customer) => {
    setUsageStatsModal({
      isOpen: true,
      customerId: customer.customer_id,
      phoneNumber: customer.phone_number,
      stats: null,
      loading: true,
    });

    try {
      const response = await axiosInstance.get(
        `/admin/customers/${customer.customer_id}/usage-stats`
      );
      setUsageStatsModal((prev) => ({
        ...prev,
        stats: response.data,
        loading: false,
      }));
    } catch (err) {
      console.error("Error fetching customer usage stats:", err);
      setUsageStatsModal((prev) => ({
        ...prev,
        stats: null,
        loading: false,
      }));
      alert(
        "Failed to load usage statistics: " +
          (err.response?.data?.message || "Unknown error")
      );
    }
  };

  const handleAllocateTime = async (e) => {
    e.preventDefault();
    setError("");

    try {
      const hoursValue = parseFloat(modal.hours);

      // Validate hours input
      if (isNaN(hoursValue) || hoursValue <= 0) {
        setError("Please enter a positive number of hours.");
        alert("Please enter a positive number of hours.");
        return;
      }

      const secondsValue = Math.round(hoursValue * 3600); // Convert hours to seconds and round

      // Ensure we have a positive integer
      if (secondsValue <= 0) {
        setError("Time allocation must result in at least 1 second.");
        alert("Time allocation must result in at least 1 second.");
        return;
      }

      console.log("Allocating time:", {
        customerId: modal.customerId,
        hours: hoursValue,
        seconds: secondsValue,
        modalHours: modal.hours,
      });

      // Endpoint: POST /api/admin/allocate-time
      const response = await axiosInstance.post("/admin/allocate-time", {
        customerId: modal.customerId,
        seconds: secondsValue,
      });

      alert(response.data.message);
      setModal({ ...modal, isOpen: false });
      fetchCustomers(); // Refresh the list after successful allocation
    } catch (err) {
      setError(err.response?.data?.message || "Time allocation failed.");
      alert(
        `Allocation Error: ${
          err.response?.data?.message || "Check server logs."
        }`
      );
    }
  };

  const openDeleteModal = (customer) => {
    setDeleteModal({
      isOpen: true,
      customerId: customer.customer_id,
      phoneNumber: customer.phone_number,
      reason: "",
    });
  };

  const handleDeleteCustomer = async (e) => {
    e.preventDefault();

    if (!deleteModal.reason.trim()) {
      alert("Please provide a reason for deletion.");
      return;
    }

    const confirmMessage = `Are you sure you want to DELETE customer ${deleteModal.phoneNumber}?\n\nThis will permanently remove:\n- Customer account\n- All devices\n- Purchase history\n- Session data\n- All associated records\n\nReason: ${deleteModal.reason}\n\nThis action CANNOT be undone!`;

    if (!window.confirm(confirmMessage)) {
      return;
    }

    try {
      const response = await axiosInstance.delete(
        `/admin/customers/${deleteModal.customerId}`,
        {
          data: { reason: deleteModal.reason.trim() },
        }
      );

      alert(
        `Customer ${deleteModal.phoneNumber} has been deleted successfully.\n\nReason: ${deleteModal.reason}`
      );
      setDeleteModal({
        isOpen: false,
        customerId: null,
        phoneNumber: "",
        reason: "",
      });
      fetchCustomers(); // Refresh the list
    } catch (err) {
      console.error("Error deleting customer:", err);
      alert(
        `Failed to delete customer: ${
          err.response?.data?.message || "Unknown error"
        }`
      );
    }
  };

  const openSuspendModal = (customer) => {
    const isSuspended =
      customer.is_suspended === 1 || customer.is_suspended === true;
    setSuspendModal({
      isOpen: true,
      customerId: customer.customer_id,
      phoneNumber: customer.phone_number,
      currentStatus: isSuspended ? "suspended" : "active",
      action: isSuspended ? "reactivate" : "suspend",
      reason: "",
    });
  };

  const handleSuspendCustomer = async (e) => {
    e.preventDefault();

    if (!suspendModal.reason.trim()) {
      alert("Please provide a reason for this action.");
      return;
    }

    const isSuspending = suspendModal.action === "suspend";
    const actionText = isSuspending ? "SUSPEND" : "REACTIVATE";
    const confirmMessage = `Are you sure you want to ${actionText} customer ${
      suspendModal.phoneNumber
    }?\n\n${
      isSuspending
        ? "This will:\n- Suspend customer account\n- Deactivate all associated devices\n- Block customer access until reactivated"
        : "This will:\n- Reactivate customer account\n- Restore device status based on remaining time\n- Allow customer access again"
    }\n\nReason: ${suspendModal.reason}\n\nThis action can be reversed later.`;

    if (!window.confirm(confirmMessage)) {
      return;
    }

    try {
      const response = await axiosInstance.patch(
        `/admin/customers/${suspendModal.customerId}/suspend`,
        {
          suspend: isSuspending,
          reason: suspendModal.reason.trim(),
        }
      );

      alert(
        `Customer ${suspendModal.phoneNumber} has been ${
          isSuspending ? "suspended" : "reactivated"
        } successfully.\n\nReason: ${suspendModal.reason}`
      );
      setSuspendModal({
        isOpen: false,
        customerId: null,
        phoneNumber: "",
        currentStatus: "active",
        action: "suspend",
        reason: "",
      });
      fetchCustomers(); // Refresh the list
    } catch (err) {
      console.error("Error with customer suspension:", err);
      alert(
        `Failed to ${suspendModal.action} customer: ${
          err.response?.data?.message || "Unknown error"
        }`
      );
    }
  };

  // --- Helper for Time Display ---
  const formatTime = (seconds) => {
    if (seconds === null) return "N/A";
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours}h ${minutes}m`;
  };

  if (loading)
    return (
      <div className="loading-state">
        <p>Loading customer data...</p>
      </div>
    );
  if (error) return <div className="error-message">{error}</div>;

  return (
    <div className="customer-list-container">
      <h2>Customer & Device Management</h2>
      <button onClick={fetchCustomers} className="refresh-btn">
        <i className="fas fa-sync-alt"></i> Refresh List
      </button>

      <div className="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Phone Number</th>
              <th>Device MAC</th>
              <th>Status</th>
              <th>Time Remaining</th>
              <th>Top-up</th>
              <th>History</th>
              <th>Usage Stats</th>
              {isAdmin && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.customer_id}>
                <td>{c.phone_number}</td>
                <td>{c.mac_address || "No Device Linked"}</td>
                <td>
                  <span
                    className={`status-${
                      c.is_suspended ? "suspended" : "inactive"
                    }`}
                  >
                    {c.is_suspended ? "SUSPENDED" : "INACTIVE"}
                  </span>
                </td>
                <td>
                  <span className="time-remaining">
                    {formatTime(c.time_remaining_seconds)}
                  </span>
                </td>
                <td>
                  {["admin", "manager", "agent"].includes(userRole) ? (
                    <button
                      className="action-button"
                      onClick={() => openAllocationModal(c)}
                      disabled={!c.mac_address}
                    >
                      {!c.mac_address ? "No Device" : "Top-up Time"}
                    </button>
                  ) : (
                    <span className="view-only-badge">View Only</span>
                  )}
                </td>
                <td>
                  {["admin", "manager", "agent"].includes(userRole) ? (
                    <button
                      className="action-button secondary"
                      onClick={() => openHistoryModal(c)}
                    >
                      View History
                    </button>
                  ) : (
                    <span className="view-only-badge">View Only</span>
                  )}
                </td>
                <td>
                  {["admin", "manager", "agent"].includes(userRole) ? (
                    <button
                      className="action-button tertiary"
                      onClick={() => openUsageStatsModal(c)}
                    >
                      Usage Stats
                    </button>
                  ) : (
                    <span className="view-only-badge">View Only</span>
                  )}
                </td>
                {isAdmin && (
                  <td>
                    <div
                      style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
                    >
                      <button
                        className={`action-button ${
                          c.is_suspended ? "success" : "warning"
                        }`}
                        onClick={() => openSuspendModal(c)}
                        title={
                          c.is_suspended
                            ? "Reactivate customer account"
                            : "Suspend customer account for security reasons"
                        }
                      >
                        {c.is_suspended ? "🔓 Reactivate" : "🚫 Suspend"}
                      </button>
                      <button
                        className="action-button danger"
                        onClick={() => openDeleteModal(c)}
                        title="Delete customer account for suspicious activity"
                      >
                        🗑️ Delete
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* --- Time Allocation Modal --- */}
      {modal.isOpen && (
        <div className="modal-backdrop">
          <form onSubmit={handleAllocateTime} className="modal-content">
            <h3>Allocate Time to {modal.phoneNumber}</h3>
            <p>Customer ID: {modal.customerId}</p>

            <label>Time in Hours:</label>
            <input
              type="number"
              min="0.25"
              step="0.25"
              value={modal.hours}
              onChange={(e) => setModal({ ...modal, hours: e.target.value })}
              required
            />
            <p style={{ marginTop: "10px" }}>
              ({formatTime(Math.round(parseFloat(modal.hours || 0) * 3600))})
            </p>

            <div className="time-presets">
              <p
                style={{
                  margin: "10px 0 5px 0",
                  fontSize: "0.9rem",
                  color: "#666",
                }}
              >
                Quick Select:
              </p>
              <div className="preset-buttons">
                {[0.5, 1, 2, 3, 4, 6, 8, 12, 24].map((hours) => (
                  <button
                    key={hours}
                    type="button"
                    className="preset-btn"
                    onClick={() => setModal({ ...modal, hours: hours })}
                  >
                    {hours === 0.5 ? "30min" : `${hours}h`}
                  </button>
                ))}
              </div>
            </div>

            <div className="modal-actions">
              <button type="submit">Confirm Allocation</button>
              <button
                type="button"
                onClick={() => setModal({ ...modal, isOpen: false })}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* --- Customer Purchase History Modal --- */}
      {historyModal.isOpen && (
        <div className="modal-backdrop">
          <div className="modal-content history-modal">
            <div className="modal-header">
              <h3>Purchase History - {historyModal.phoneNumber}</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() =>
                  setHistoryModal({ ...historyModal, isOpen: false })
                }
              >
                ×
              </button>
            </div>

            <div className="modal-body">
              {historyModal.loading ? (
                <p>Loading purchase history...</p>
              ) : !Array.isArray(historyModal.history) ||
                historyModal.history.length === 0 ? (
                <p>No purchase history found for this customer.</p>
              ) : (
                <div className="history-table-container">
                  <table className="history-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Transaction ID</th>
                        <th>Amount (¢)</th>
                        <th>Time Added</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historyModal.history.map((purchase) => (
                        <tr key={purchase.transaction_id}>
                          <td>
                            {new Date(purchase.created_at).toLocaleDateString()}
                          </td>
                          <td className="transaction-id">
                            {purchase.transaction_id}
                          </td>
                          <td>¢ {purchase.amount.toLocaleString()}</td>
                          <td>{formatTime(purchase.time_seconds)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                onClick={() =>
                  setHistoryModal({ ...historyModal, isOpen: false })
                }
                className="close-modal-btn"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- Usage Statistics Modal --- */}
      {usageStatsModal.isOpen && (
        <div className="modal-backdrop">
          <div className="modal-content usage-stats-modal">
            <div className="modal-header">
              <h3>Usage Statistics - {usageStatsModal.phoneNumber}</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() =>
                  setUsageStatsModal({ ...usageStatsModal, isOpen: false })
                }
              >
                ×
              </button>
            </div>

            <div className="modal-body">
              {usageStatsModal.loading ? (
                <p>Loading usage statistics...</p>
              ) : !usageStatsModal.stats ? (
                <p>No usage statistics available for this customer.</p>
              ) : (
                <div className="stats-container">
                  <div className="stats-summary">
                    <h4>Overall Statistics</h4>
                    <div className="stats-grid">
                      <div className="stat-card">
                        <div className="stat-value">
                          {usageStatsModal.stats.totalPurchases || 0}
                        </div>
                        <div className="stat-label">Total Purchases</div>
                      </div>
                      <div className="stat-card">
                        <div className="stat-value">
                          ¢
                          {(
                            usageStatsModal.stats.totalSpent || 0
                          ).toLocaleString()}
                        </div>
                        <div className="stat-label">Total Spent</div>
                      </div>
                      <div className="stat-card">
                        <div className="stat-value">
                          {formatTime(
                            usageStatsModal.stats.totalTimeAllocated || 0
                          )}
                        </div>
                        <div className="stat-label">Total Time Allocated</div>
                      </div>
                      <div className="stat-card">
                        <div className="stat-value">
                          {formatTime(usageStatsModal.stats.totalTimeUsed || 0)}
                        </div>
                        <div className="stat-label">Total Time Used</div>
                      </div>
                    </div>
                  </div>

                  <div className="device-stats">
                    <h4>Current Device Status</h4>
                    <div className="device-info">
                      <p>
                        <strong>Status:</strong>{" "}
                        <span
                          className={`status-${
                            usageStatsModal.stats.deviceStatus?.toLowerCase() ||
                            "inactive"
                          }`}
                        >
                          {usageStatsModal.stats.deviceStatus || "INACTIVE"}
                        </span>
                      </p>
                      <p>
                        <strong>Time Remaining:</strong>{" "}
                        {formatTime(usageStatsModal.stats.timeRemaining || 0)}
                      </p>
                      <p>
                        <strong>Usage Rate:</strong>{" "}
                        {usageStatsModal.stats.usagePercentage || 0}% of
                        allocated time used
                      </p>
                      <p>
                        <strong>Last Active:</strong>{" "}
                        {usageStatsModal.stats.lastActive
                          ? new Date(
                              usageStatsModal.stats.lastActive
                            ).toLocaleString()
                          : "Never"}
                      </p>
                    </div>
                  </div>

                  {usageStatsModal.stats.recentActivity &&
                    usageStatsModal.stats.recentActivity.length > 0 && (
                      <div className="recent-activity">
                        <h4>Recent Activity</h4>
                        <div className="activity-list">
                          {usageStatsModal.stats.recentActivity.map(
                            (activity, index) => (
                              <div key={index} className="activity-item">
                                <span className="activity-date">
                                  {new Date(activity.date).toLocaleDateString()}
                                </span>
                                <span className="activity-desc">
                                  {activity.description}
                                </span>
                                <span className="activity-amount">
                                  {activity.amount}
                                </span>
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    )}
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                onClick={() =>
                  setUsageStatsModal({ ...usageStatsModal, isOpen: false })
                }
                className="close-modal-btn"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- Delete Customer Modal --- */}
      {deleteModal.isOpen && (
        <div className="modal-backdrop">
          <form
            onSubmit={handleDeleteCustomer}
            className="modal-content delete-modal"
          >
            <div className="modal-header">
              <h3>⚠️ Delete Customer Account</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() =>
                  setDeleteModal({ ...deleteModal, isOpen: false })
                }
              >
                ×
              </button>
            </div>

            <div className="modal-body">
              <div className="warning-message">
                <p>
                  <strong>WARNING:</strong> This action will permanently delete:
                </p>
                <ul>
                  <li>
                    Customer: <strong>{deleteModal.phoneNumber}</strong>
                  </li>
                  <li>All associated devices</li>
                  <li>Purchase history and transactions</li>
                  <li>Session analytics and behavior data</li>
                  <li>All database records for this customer</li>
                </ul>
                <p style={{ color: "#d32f2f", fontWeight: "bold" }}>
                  This action CANNOT be undone!
                </p>
              </div>

              <div className="form-group">
                <label htmlFor="deleteReason">
                  <strong>Reason for Deletion (Required):</strong>
                </label>
                <textarea
                  id="deleteReason"
                  value={deleteModal.reason}
                  onChange={(e) =>
                    setDeleteModal({ ...deleteModal, reason: e.target.value })
                  }
                  placeholder="e.g., Suspicious login activity, Fraudulent registration, Policy violation, etc."
                  rows="3"
                  required
                  style={{
                    width: "100%",
                    padding: "8px",
                    border: "1px solid #ccc",
                    borderRadius: "4px",
                    resize: "vertical",
                  }}
                />
              </div>

              <div className="preset-reasons">
                <p
                  style={{
                    margin: "10px 0 5px 0",
                    fontSize: "0.9rem",
                    color: "#666",
                  }}
                >
                  Quick Select Reason:
                </p>
                <div className="reason-buttons">
                  {[
                    "Suspicious login patterns",
                    "Fraudulent registration",
                    "Multiple failed authentication attempts",
                    "Policy violation",
                    "Spam/abuse activity",
                    "Security concern",
                  ].map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      className="preset-reason-btn"
                      onClick={() => setDeleteModal({ ...deleteModal, reason })}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="submit"
                className="delete-confirm-btn"
                disabled={!deleteModal.reason.trim()}
              >
                🗑️ Confirm Delete
              </button>
              <button
                type="button"
                onClick={() =>
                  setDeleteModal({ ...deleteModal, isOpen: false })
                }
                className="cancel-btn"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* --- Suspend/Reactivate Customer Modal --- */}
      {suspendModal.isOpen && (
        <div className="modal-backdrop">
          <form
            onSubmit={handleSuspendCustomer}
            className="modal-content suspend-modal"
          >
            <div className="modal-header">
              <h3>
                {suspendModal.action === "suspend"
                  ? "🚫 Suspend"
                  : "🔓 Reactivate"}{" "}
                Customer Account
              </h3>
              <button
                type="button"
                className="close-btn"
                onClick={() =>
                  setSuspendModal({ ...suspendModal, isOpen: false })
                }
              >
                ×
              </button>
            </div>

            <div className="modal-body">
              <div className="info-message">
                <p>
                  <strong>Customer:</strong> {suspendModal.phoneNumber}
                </p>
                <p>
                  <strong>Current Status:</strong>
                  <span className={`status-${suspendModal.currentStatus}`}>
                    {suspendModal.currentStatus === "suspended"
                      ? " SUSPENDED"
                      : " ACTIVE"}
                  </span>
                </p>
                <p>
                  <strong>Action:</strong>
                  {suspendModal.action === "suspend"
                    ? " Suspend customer account and deactivate all devices"
                    : " Reactivate customer account and restore device access"}
                </p>
              </div>

              {suspendModal.action === "suspend" && (
                <div className="warning-message">
                  <p>
                    <strong>Suspension Effects:</strong>
                  </p>
                  <ul>
                    <li>Customer will lose immediate access to all services</li>
                    <li>
                      All associated devices will be set to EXHAUSTED status
                    </li>
                    <li>Customer cannot log in or make purchases</li>
                    <li>Action is reversible and can be undone later</li>
                  </ul>
                </div>
              )}

              {suspendModal.action === "reactivate" && (
                <div className="success-message">
                  <p>
                    <strong>Reactivation Effects:</strong>
                  </p>
                  <ul>
                    <li>Customer will regain access to their account</li>
                    <li>Devices will be restored to appropriate status</li>
                    <li>Customer can log in and make purchases again</li>
                    <li>Previous suspension will be logged for audit</li>
                  </ul>
                </div>
              )}

              <div className="form-group">
                <label htmlFor="suspendReason">
                  <strong>
                    Reason for{" "}
                    {suspendModal.action === "suspend"
                      ? "Suspension"
                      : "Reactivation"}{" "}
                    (Required):
                  </strong>
                </label>
                <textarea
                  id="suspendReason"
                  value={suspendModal.reason}
                  onChange={(e) =>
                    setSuspendModal({ ...suspendModal, reason: e.target.value })
                  }
                  placeholder={
                    suspendModal.action === "suspend"
                      ? "e.g., Suspicious login activity, Multiple failed payments, Security breach concern, etc."
                      : "e.g., Issue resolved, Account verified, Customer appeal approved, etc."
                  }
                  rows="3"
                  required
                  style={{
                    width: "100%",
                    padding: "8px",
                    border: "1px solid #ccc",
                    borderRadius: "4px",
                    resize: "vertical",
                  }}
                />
              </div>

              <div className="preset-reasons">
                <p
                  style={{
                    margin: "10px 0 5px 0",
                    fontSize: "0.9rem",
                    color: "#666",
                  }}
                >
                  Quick Select Reason:
                </p>
                <div className="reason-buttons">
                  {(suspendModal.action === "suspend"
                    ? [
                        "Suspicious login patterns",
                        "Multiple failed payment attempts",
                        "Potential account compromise",
                        "Fraudulent activity detected",
                        "Security policy violation",
                        "Customer request for security hold",
                      ]
                    : [
                        "Issue resolved successfully",
                        "Account verification completed",
                        "Customer appeal approved",
                        "Security review passed",
                        "Temporary hold expired",
                        "Management authorization",
                      ]
                  ).map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      className="preset-reason-btn"
                      onClick={() =>
                        setSuspendModal({ ...suspendModal, reason })
                      }
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="submit"
                className={
                  suspendModal.action === "suspend"
                    ? "warning-confirm-btn"
                    : "success-confirm-btn"
                }
                disabled={!suspendModal.reason.trim()}
              >
                {suspendModal.action === "suspend"
                  ? "🚫 Confirm Suspension"
                  : "🔓 Confirm Reactivation"}
              </button>
              <button
                type="button"
                onClick={() =>
                  setSuspendModal({ ...suspendModal, isOpen: false })
                }
                className="cancel-btn"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default CustomerList;

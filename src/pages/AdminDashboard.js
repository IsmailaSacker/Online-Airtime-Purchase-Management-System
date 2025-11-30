// /client/src/pages/AdminDashboard.js

import React, { useState, useEffect } from "react";
import { Routes, Route, useNavigate, useLocation } from "react-router-dom";
import sessionTracker from "../services/sessionTracker";

// Import components
import CustomerList from "../components/Admin/CustomerList";
import PackageConfiguration from "../components/Admin/PackageConfiguration";
import StaffManagement from "../components/Admin/StaffManagement";
import AgentManagement from "../components/Admin/AgentManagement";
import StaffDashboard from "../components/Admin/StaffDashboard";
import ActivityLogs from "../components/Admin/ActivityLogs";
import AnalyticsDashboard from "../components/Admin/AnalyticsDashboard";
import AdminNavbar from "../components/Layout/AdminNavbar";

function AdminDashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const [userRole, setUserRole] = useState("");
  const [userName, setUserName] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Load user info from localStorage
    const userString = localStorage.getItem("user");
    if (!userString) {
      navigate("/admin/login");
      return;
    }

    try {
      const user = JSON.parse(userString);
      setUserRole(user.role);
      setUserName(user.fullname);
      setLoading(false);

      // Start session tracking for analytics
      const userId = user.id || user.customerId || "unknown";
      sessionTracker.startSession(userId, user.role);
      sessionTracker.trackPageView("admin_dashboard");

      // No automatic redirect, let user stay on dashboard home
    } catch (err) {
      console.error("Error parsing user data:", err);
      navigate("/admin/login");
    }
  }, [navigate, location.pathname]);

  // Track page navigation changes
  useEffect(() => {
    if (userRole) {
      const pageName = location.pathname.split("/").pop() || "dashboard";
      sessionTracker.trackPageView(`admin_${pageName}`);
    }
  }, [location.pathname, userRole]);

  const handleLogout = () => {
    // End session tracking
    sessionTracker.trackUserAction("logout", { user_role: userRole });
    sessionTracker.endSession();

    localStorage.clear();
    navigate("/admin/login");
  };

  if (loading) {
    return (
      <div
        className="d-flex justify-content-center align-items-center"
        style={{ minHeight: "100vh" }}
      >
        <div className="card p-6 text-center">
          <div className="spinner mb-4"></div>
          <p className="text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  // If user is staff (basic role only), show the specialized staff dashboard
  // Agents, Managers, and Admins get the full admin interface
  if (userRole === "staff") {
    return <StaffDashboard />;
  }

  return (
    <div
      className="admin-dashboard"
      style={{ display: "flex", minHeight: "100vh" }}
    >
      {/* Sidebar Navigation */}
      <AdminNavbar userRole={userRole} />

      {/* Main Content Area */}
      <div
        className="main-content"
        style={{
          marginLeft: "280px", // Default sidebar width
          flex: 1,
          minHeight: "100vh",
          background: "linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)",
          transition: "margin-left 0.3s ease",
        }}
      >
        {/* Top Header */}
        <header
          className="top-header"
          style={{
            background: "white",
            borderBottom: "1px solid #e2e8f0",
            padding: "1rem 2rem",
            boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
            position: "sticky",
            top: 0,
            zIndex: 100,
          }}
        >
          <div className="d-flex justify-content-between align-items-center">
            <div>
              <h1
                style={{
                  margin: 0,
                  fontSize: "1.5rem",
                  fontWeight: "600",
                  color: "#1e293b",
                }}
              >
                🏢 Admin Portal
              </h1>
              <p style={{ margin: 0, color: "#64748b", fontSize: "0.9rem" }}>
                Comprehensive management system for airtime services
              </p>
            </div>
            <div className="d-flex align-items-center gap-3">
              <div className="text-end">
                <div
                  style={{
                    fontSize: "0.9rem",
                    fontWeight: "500",
                    color: "#374151",
                  }}
                >
                  Welcome, {userName}
                </div>
                <div style={{ fontSize: "0.75rem", color: "#6b7280" }}>
                  Role: {userRole.toUpperCase()}
                </div>
              </div>
              <button
                onClick={handleLogout}
                style={{
                  background: "linear-gradient(135deg, #ef4444, #dc2626)",
                  border: "none",
                  borderRadius: "8px",
                  color: "white",
                  padding: "0.5rem 1rem",
                  fontSize: "0.85rem",
                  fontWeight: "500",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  transition: "all 0.2s ease",
                  boxShadow: "0 2px 4px rgba(239,68,68,0.2)",
                }}
                onMouseOver={(e) => {
                  e.target.style.transform = "translateY(-1px)";
                  e.target.style.boxShadow = "0 4px 8px rgba(239,68,68,0.3)";
                }}
                onMouseOut={(e) => {
                  e.target.style.transform = "translateY(0)";
                  e.target.style.boxShadow = "0 2px 4px rgba(239,68,68,0.2)";
                }}
              >
                <i className="fas fa-sign-out-alt"></i>
                Logout
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main style={{ padding: "2rem" }}>
          <div style={{ maxWidth: "1400px", margin: "0 auto" }}>
            <Routes>
              {/* Customer Management */}
              <Route
                path="customers"
                element={<CustomerList userRole={userRole} />}
              />

              {/* Package Management - Manager+ only (agents excluded) */}
              <Route
                path="packages"
                element={
                  ["admin", "manager", "staff"].includes(userRole) ? (
                    <PackageConfiguration />
                  ) : (
                    <div>Access Denied - Manager access required</div>
                  )
                }
              />

              {/* Staff Management (Admin Only) */}
              <Route
                path="staff"
                element={
                  userRole === "admin" ? (
                    <StaffManagement />
                  ) : (
                    <div>Access Denied</div>
                  )
                }
              />

              {/* Agent Management (Manager+ Only) */}
              <Route
                path="agents"
                element={
                  ["admin", "manager"].includes(userRole) ? (
                    <AgentManagement />
                  ) : (
                    <div>Access Denied - Manager access required</div>
                  )
                }
              />

              {/* Activity Logs & Security (Admin Only) */}
              <Route
                path="logs"
                element={
                  userRole === "admin" ? (
                    <ActivityLogs />
                  ) : (
                    <div>Access Denied - Admin access required</div>
                  )
                }
              />

              {/* Analytics & Reporting (Manager+ Only) */}
              <Route
                path="analytics"
                element={
                  ["admin", "manager"].includes(userRole) ? (
                    <AnalyticsDashboard />
                  ) : (
                    <div>Access Denied - Manager access required</div>
                  )
                }
              />

              {/* Default Route - Dashboard Home */}
              <Route
                path="*"
                element={
                  <div className="card">
                    <div className="card-header text-center">
                      <h2 className="card-title">🎯 Dashboard Overview</h2>
                      <p className="mb-0" style={{ color: "var(--gray-600)" }}>
                        Choose a section to manage your airtime services
                      </p>
                    </div>
                    <div className="card-body">
                      <div className="d-flex flex-wrap gap-6">
                        <div
                          className="card flex-1"
                          style={{ minWidth: "280px" }}
                        >
                          <div className="card-body text-center">
                            <div
                              className="mb-4"
                              style={{
                                fontSize: "3rem",
                                color: "var(--primary-600)",
                              }}
                            >
                              👥
                            </div>
                            <h3 className="card-title">Customer Management</h3>
                            <p style={{ color: "var(--gray-600)" }}>
                              View and manage customer accounts, track airtime
                              purchases, and monitor usage.
                            </p>
                            <button
                              className="btn btn-primary w-100"
                              onClick={() =>
                                navigate("/admin/dashboard/customers")
                              }
                            >
                              <i className="fas fa-users"></i> Go to Customers
                            </button>
                          </div>
                        </div>

                        {["admin", "manager", "staff"].includes(userRole) && (
                          <div
                            className="card flex-1"
                            style={{ minWidth: "280px" }}
                          >
                            <div className="card-body text-center">
                              <div
                                className="mb-4"
                                style={{
                                  fontSize: "3rem",
                                  color: "var(--success-600)",
                                }}
                              >
                                📦
                              </div>
                              <h3 className="card-title">Package Management</h3>
                              <p style={{ color: "var(--gray-600)" }}>
                                Configure airtime packages, set pricing, and
                                manage availability.
                              </p>
                              <button
                                className="btn btn-success w-100"
                                onClick={() =>
                                  navigate("/admin/dashboard/packages")
                                }
                              >
                                <i className="fas fa-box"></i>{" "}
                                {userRole === "staff"
                                  ? "View Packages"
                                  : "Manage Packages"}
                              </button>
                            </div>
                          </div>
                        )}

                        {["admin", "manager"].includes(userRole) && (
                          <div
                            className="card flex-1"
                            style={{ minWidth: "280px" }}
                          >
                            <div className="card-body text-center">
                              <div
                                className="mb-4"
                                style={{
                                  fontSize: "3rem",
                                  color: "var(--warning-600)",
                                }}
                              >
                                🎧
                              </div>
                              <h3 className="card-title">Agent Management</h3>
                              <p style={{ color: "var(--gray-600)" }}>
                                Supervise agents, track their activity, and
                                manage agent accounts.
                              </p>
                              <button
                                className="btn btn-warning w-100"
                                onClick={() =>
                                  navigate("/admin/dashboard/agents")
                                }
                              >
                                <i className="fas fa-headset"></i> Manage Agents
                              </button>
                            </div>
                          </div>
                        )}

                        {["admin", "manager"].includes(userRole) && (
                          <div
                            className="card flex-1"
                            style={{ minWidth: "280px" }}
                          >
                            <div className="card-body text-center">
                              <div
                                className="mb-4"
                                style={{
                                  fontSize: "3rem",
                                  color: "var(--info-600)",
                                }}
                              >
                                📊
                              </div>
                              <h3 className="card-title">
                                Analytics & Reporting
                              </h3>
                              <p style={{ color: "var(--gray-600)" }}>
                                Comprehensive business intelligence, user
                                activity tracking, and performance metrics.
                              </p>
                              <button
                                className="btn btn-info w-100"
                                onClick={() =>
                                  navigate("/admin/dashboard/analytics")
                                }
                              >
                                <i className="fas fa-chart-line"></i> View
                                Analytics
                              </button>
                            </div>
                          </div>
                        )}

                        {userRole === "admin" && (
                          <div
                            className="card flex-1"
                            style={{ minWidth: "280px" }}
                          >
                            <div className="card-body text-center">
                              <div
                                className="mb-4"
                                style={{
                                  fontSize: "3rem",
                                  color: "var(--secondary-600)",
                                }}
                              >
                                🛡️
                              </div>
                              <h3 className="card-title">Staff Management</h3>
                              <p style={{ color: "var(--gray-600)" }}>
                                Add and manage staff accounts, set roles and
                                permissions.
                              </p>
                              <button
                                className="btn"
                                style={{
                                  background:
                                    "linear-gradient(135deg, var(--secondary-600), var(--secondary-700))",
                                  color: "white",
                                  width: "100%",
                                }}
                                onClick={() =>
                                  navigate("/admin/dashboard/staff")
                                }
                              >
                                <i className="fas fa-user-shield"></i> Manage
                                Staff
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                }
              />
            </Routes>
          </div>
        </main>

        {/* Footer */}
        <footer
          style={{
            background: "white",
            borderTop: "1px solid #e2e8f0",
            padding: "1rem 2rem",
            marginTop: "auto",
          }}
        >
          <div className="d-flex justify-content-between align-items-center">
            <p style={{ margin: 0, color: "#64748b", fontSize: "0.85rem" }}>
              © 2025 Airtime Management System. All rights reserved.
            </p>
            <div className="d-flex align-items-center gap-3">
              <span
                style={{
                  background: "linear-gradient(135deg, #3b82f6, #2563eb)",
                  color: "white",
                  padding: "0.25rem 0.75rem",
                  borderRadius: "12px",
                  fontSize: "0.75rem",
                  fontWeight: "500",
                }}
              >
                {userRole.toUpperCase()}
              </span>
              <span style={{ color: "#9ca3af", fontSize: "0.8rem" }}>
                Version 1.0.0
              </span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default AdminDashboard;

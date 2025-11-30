import React, { useState, useEffect } from "react";
import { NavLink } from "react-router-dom";

function AdminNavbar({ userRole }) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  // Determine if the user has any staff access (Staff, Agent, Manager, or Admin)
  const hasStaffAccess = ["admin", "manager", "agent", "staff"].includes(
    userRole
  );

  // Handle responsive behavior - MUST be called before any conditional returns
  useEffect(() => {
    if (!hasStaffAccess) return; // Only run effect if user has access

    const handleResize = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobile(mobile);
      if (mobile && !isCollapsed) {
        setIsCollapsed(true);
      }
    };

    window.addEventListener("resize", handleResize);
    handleResize(); // Call on mount

    return () => window.removeEventListener("resize", handleResize);
  }, [isCollapsed, hasStaffAccess]);

  // Update main content margin based on sidebar state - MUST be called before any conditional returns
  useEffect(() => {
    if (!hasStaffAccess) return; // Only run effect if user has access

    const mainContent = document.querySelector(".main-content");
    if (mainContent) {
      if (isMobile) {
        mainContent.style.marginLeft = isCollapsed ? "0" : "280px";
      } else {
        mainContent.style.marginLeft = isCollapsed ? "70px" : "280px";
      }
    }
  }, [isCollapsed, isMobile, hasStaffAccess]);

  const toggleSidebar = () => {
    setIsCollapsed(!isCollapsed);
  };

  // Early return after all hooks have been called
  if (!hasStaffAccess) return null;

  return (
    <div
      className="admin-sidebar"
      style={{
        position: "fixed",
        left: 0,
        top: 0,
        height: "100vh",
        width: isCollapsed ? "70px" : "280px",
        background: "linear-gradient(180deg, #1e3a8a 0%, #1e40af 100%)",
        boxShadow: "2px 0 10px rgba(0,0,0,0.1)",
        zIndex: 1000,
        transition: "all 0.3s ease",
        borderRight: "1px solid rgba(255,255,255,0.1)",
      }}
    >
      {/* Sidebar Header */}
      <div
        style={{
          padding: "1.5rem 1rem",
          borderBottom: "1px solid rgba(255,255,255,0.1)",
          display: "flex",
          alignItems: "center",
          justifyContent: isCollapsed ? "center" : "space-between",
        }}
      >
        {!isCollapsed && (
          <div>
            <h4
              style={{
                color: "white",
                margin: 0,
                fontSize: "1.1rem",
                fontWeight: "600",
              }}
            >
              Admin Panel
            </h4>
            <small
              style={{ color: "rgba(255,255,255,0.7)", fontSize: "0.8rem" }}
            >
              {userRole.toUpperCase()}
            </small>
          </div>
        )}
        <button
          onClick={toggleSidebar}
          style={{
            background: "rgba(255,255,255,0.1)",
            border: "1px solid rgba(255,255,255,0.2)",
            borderRadius: "6px",
            color: "white",
            width: "36px",
            height: "36px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            transition: "all 0.2s ease",
          }}
          onMouseOver={(e) => {
            e.target.style.background = "rgba(255,255,255,0.2)";
          }}
          onMouseOut={(e) => {
            e.target.style.background = "rgba(255,255,255,0.1)";
          }}
        >
          <i
            className={`fas fa-${
              isCollapsed ? "chevron-right" : "chevron-left"
            }`}
          ></i>
        </button>
      </div>

      {/* Navigation Links */}
      <nav style={{ padding: "1rem 0", flex: 1, overflowY: "auto" }}>
        {/* Dashboard Home */}
        <NavLink
          to="/admin/dashboard"
          className="sidebar-nav-link"
          style={({ isActive }) => ({
            display: "flex",
            alignItems: "center",
            padding: isCollapsed ? "0.75rem 0" : "0.75rem 1.5rem",
            color: isActive ? "#ffffff" : "rgba(255,255,255,0.8)",
            textDecoration: "none",
            transition: "all 0.2s ease",
            background: isActive ? "rgba(255,255,255,0.15)" : "transparent",
            borderRight: isActive
              ? "3px solid #3b82f6"
              : "3px solid transparent",
            justifyContent: isCollapsed ? "center" : "flex-start",
          })}
          onMouseOver={(e) => {
            if (
              !e.target
                .closest(".sidebar-nav-link")
                .classList.contains("active")
            ) {
              e.target.closest(".sidebar-nav-link").style.background =
                "rgba(255,255,255,0.1)";
            }
          }}
          onMouseOut={(e) => {
            if (
              !e.target
                .closest(".sidebar-nav-link")
                .classList.contains("active")
            ) {
              e.target.closest(".sidebar-nav-link").style.background =
                "transparent";
            }
          }}
        >
          <i
            className="fas fa-home"
            style={{ minWidth: "20px", fontSize: "1.1rem" }}
          ></i>
          {!isCollapsed && (
            <span
              style={{
                marginLeft: "12px",
                fontSize: "0.95rem",
                fontWeight: "500",
              }}
            >
              Dashboard
            </span>
          )}
        </NavLink>

        {/* Customer Management - Available to Agents, Managers, and Admins (NOT basic staff) */}
        {["admin", "manager", "agent"].includes(userRole) && (
          <NavLink
            to="/admin/dashboard/customers"
            className="sidebar-nav-link"
            style={({ isActive }) => ({
              display: "flex",
              alignItems: "center",
              padding: isCollapsed ? "0.75rem 0" : "0.75rem 1.5rem",
              color: isActive ? "#ffffff" : "rgba(255,255,255,0.8)",
              textDecoration: "none",
              transition: "all 0.2s ease",
              background: isActive ? "rgba(255,255,255,0.15)" : "transparent",
              borderRight: isActive
                ? "3px solid #10b981"
                : "3px solid transparent",
              justifyContent: isCollapsed ? "center" : "flex-start",
            })}
            onMouseOver={(e) => {
              if (
                !e.target
                  .closest(".sidebar-nav-link")
                  .classList.contains("active")
              ) {
                e.target.closest(".sidebar-nav-link").style.background =
                  "rgba(255,255,255,0.1)";
              }
            }}
            onMouseOut={(e) => {
              if (
                !e.target
                  .closest(".sidebar-nav-link")
                  .classList.contains("active")
              ) {
                e.target.closest(".sidebar-nav-link").style.background =
                  "transparent";
              }
            }}
          >
            <i
              className="fas fa-users"
              style={{ minWidth: "20px", fontSize: "1.1rem" }}
            ></i>
            {!isCollapsed && (
              <span
                style={{
                  marginLeft: "12px",
                  fontSize: "0.95rem",
                  fontWeight: "500",
                }}
              >
                Customers
              </span>
            )}
          </NavLink>
        )}

        {/* Package Management - Available to Manager+ only (agents excluded) */}
        {["admin", "manager", "staff"].includes(userRole) && (
          <NavLink
            to="/admin/dashboard/packages"
            className="sidebar-nav-link"
            style={({ isActive }) => ({
              display: "flex",
              alignItems: "center",
              padding: isCollapsed ? "0.75rem 0" : "0.75rem 1.5rem",
              color: isActive ? "#ffffff" : "rgba(255,255,255,0.8)",
              textDecoration: "none",
              transition: "all 0.2s ease",
              background: isActive ? "rgba(255,255,255,0.15)" : "transparent",
              borderRight: isActive
                ? "3px solid #f59e0b"
                : "3px solid transparent",
              justifyContent: isCollapsed ? "center" : "flex-start",
            })}
            onMouseOver={(e) => {
              if (
                !e.target
                  .closest(".sidebar-nav-link")
                  .classList.contains("active")
              ) {
                e.target.closest(".sidebar-nav-link").style.background =
                  "rgba(255,255,255,0.1)";
              }
            }}
            onMouseOut={(e) => {
              if (
                !e.target
                  .closest(".sidebar-nav-link")
                  .classList.contains("active")
              ) {
                e.target.closest(".sidebar-nav-link").style.background =
                  "transparent";
              }
            }}
          >
            <i
              className="fas fa-box"
              style={{ minWidth: "20px", fontSize: "1.1rem" }}
            ></i>
            {!isCollapsed && (
              <span
                style={{
                  marginLeft: "12px",
                  fontSize: "0.95rem",
                  fontWeight: "500",
                }}
              >
                Packages
              </span>
            )}
          </NavLink>
        )}

        {/* Agent Management - Manager+ Only */}
        {["admin", "manager"].includes(userRole) && (
          <NavLink
            to="/admin/dashboard/agents"
            className="sidebar-nav-link"
            style={({ isActive }) => ({
              display: "flex",
              alignItems: "center",
              padding: isCollapsed ? "0.75rem 0" : "0.75rem 1.5rem",
              color: isActive ? "#ffffff" : "rgba(255,255,255,0.8)",
              textDecoration: "none",
              transition: "all 0.2s ease",
              background: isActive ? "rgba(255,255,255,0.15)" : "transparent",
              borderRight: isActive
                ? "3px solid #8b5cf6"
                : "3px solid transparent",
              justifyContent: isCollapsed ? "center" : "flex-start",
            })}
            onMouseOver={(e) => {
              if (
                !e.target
                  .closest(".sidebar-nav-link")
                  .classList.contains("active")
              ) {
                e.target.closest(".sidebar-nav-link").style.background =
                  "rgba(255,255,255,0.1)";
              }
            }}
            onMouseOut={(e) => {
              if (
                !e.target
                  .closest(".sidebar-nav-link")
                  .classList.contains("active")
              ) {
                e.target.closest(".sidebar-nav-link").style.background =
                  "transparent";
              }
            }}
          >
            <i
              className="fas fa-headset"
              style={{ minWidth: "20px", fontSize: "1.1rem" }}
            ></i>
            {!isCollapsed && (
              <span
                style={{
                  marginLeft: "12px",
                  fontSize: "0.95rem",
                  fontWeight: "500",
                }}
              >
                Agents
              </span>
            )}
          </NavLink>
        )}

        {/* Analytics & Reporting - Manager+ Only */}
        {["admin", "manager"].includes(userRole) && (
          <NavLink
            to="/admin/dashboard/analytics"
            className="sidebar-nav-link"
            style={({ isActive }) => ({
              display: "flex",
              alignItems: "center",
              padding: isCollapsed ? "0.75rem 0" : "0.75rem 1.5rem",
              color: isActive ? "#ffffff" : "rgba(255,255,255,0.8)",
              textDecoration: "none",
              transition: "all 0.2s ease",
              background: isActive ? "rgba(255,255,255,0.15)" : "transparent",
              borderRight: isActive
                ? "3px solid #06b6d4"
                : "3px solid transparent",
              justifyContent: isCollapsed ? "center" : "flex-start",
            })}
            onMouseOver={(e) => {
              if (
                !e.target
                  .closest(".sidebar-nav-link")
                  .classList.contains("active")
              ) {
                e.target.closest(".sidebar-nav-link").style.background =
                  "rgba(255,255,255,0.1)";
              }
            }}
            onMouseOut={(e) => {
              if (
                !e.target
                  .closest(".sidebar-nav-link")
                  .classList.contains("active")
              ) {
                e.target.closest(".sidebar-nav-link").style.background =
                  "transparent";
              }
            }}
          >
            <i
              className="fas fa-chart-line"
              style={{ minWidth: "20px", fontSize: "1.1rem" }}
            ></i>
            {!isCollapsed && (
              <span
                style={{
                  marginLeft: "12px",
                  fontSize: "0.95rem",
                  fontWeight: "500",
                }}
              >
                Analytics
              </span>
            )}
          </NavLink>
        )}

        {/* Staff Management - Admin Only */}
        {userRole === "admin" && (
          <NavLink
            to="/admin/dashboard/staff"
            className="sidebar-nav-link"
            style={({ isActive }) => ({
              display: "flex",
              alignItems: "center",
              padding: isCollapsed ? "0.75rem 0" : "0.75rem 1.5rem",
              color: isActive ? "#ffffff" : "rgba(255,255,255,0.8)",
              textDecoration: "none",
              transition: "all 0.2s ease",
              background: isActive ? "rgba(255,255,255,0.15)" : "transparent",
              borderRight: isActive
                ? "3px solid #ec4899"
                : "3px solid transparent",
              justifyContent: isCollapsed ? "center" : "flex-start",
            })}
            onMouseOver={(e) => {
              if (
                !e.target
                  .closest(".sidebar-nav-link")
                  .classList.contains("active")
              ) {
                e.target.closest(".sidebar-nav-link").style.background =
                  "rgba(255,255,255,0.1)";
              }
            }}
            onMouseOut={(e) => {
              if (
                !e.target
                  .closest(".sidebar-nav-link")
                  .classList.contains("active")
              ) {
                e.target.closest(".sidebar-nav-link").style.background =
                  "transparent";
              }
            }}
          >
            <i
              className="fas fa-user-shield"
              style={{ minWidth: "20px", fontSize: "1.1rem" }}
            ></i>
            {!isCollapsed && (
              <span
                style={{
                  marginLeft: "12px",
                  fontSize: "0.95rem",
                  fontWeight: "500",
                }}
              >
                Staff
              </span>
            )}
          </NavLink>
        )}

        {/* Activity Logs & Security - Admin Only */}
        {userRole === "admin" && (
          <NavLink
            to="/admin/dashboard/logs"
            className="sidebar-nav-link"
            style={({ isActive }) => ({
              display: "flex",
              alignItems: "center",
              padding: isCollapsed ? "0.75rem 0" : "0.75rem 1.5rem",
              color: isActive ? "#ffffff" : "rgba(255,255,255,0.8)",
              textDecoration: "none",
              transition: "all 0.2s ease",
              background: isActive ? "rgba(255,255,255,0.15)" : "transparent",
              borderRight: isActive
                ? "3px solid #ef4444"
                : "3px solid transparent",
              justifyContent: isCollapsed ? "center" : "flex-start",
            })}
            onMouseOver={(e) => {
              if (
                !e.target
                  .closest(".sidebar-nav-link")
                  .classList.contains("active")
              ) {
                e.target.closest(".sidebar-nav-link").style.background =
                  "rgba(255,255,255,0.1)";
              }
            }}
            onMouseOut={(e) => {
              if (
                !e.target
                  .closest(".sidebar-nav-link")
                  .classList.contains("active")
              ) {
                e.target.closest(".sidebar-nav-link").style.background =
                  "transparent";
              }
            }}
          >
            <i
              className="fas fa-shield-alt"
              style={{ minWidth: "20px", fontSize: "1.1rem" }}
            ></i>
            {!isCollapsed && (
              <span
                style={{
                  marginLeft: "12px",
                  fontSize: "0.95rem",
                  fontWeight: "500",
                }}
              >
                Logs
              </span>
            )}
          </NavLink>
        )}
      </nav>

      {/* Sidebar Footer */}
      {!isCollapsed && (
        <div
          style={{
            padding: "1rem 1.5rem",
            borderTop: "1px solid rgba(255,255,255,0.1)",
            background: "rgba(0,0,0,0.1)",
          }}
        >
          <div
            style={{
              color: "rgba(255,255,255,0.6)",
              fontSize: "0.75rem",
              textAlign: "center",
            }}
          >
            Airtime Management v1.0
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminNavbar;

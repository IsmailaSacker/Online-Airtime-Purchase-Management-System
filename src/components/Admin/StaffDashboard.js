// /src/components/Admin/StaffDashboard.js

import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axiosInstance from "../../api/axiosInstance";
import {
  FaUsers,
  FaBox,
  FaWifi,
  FaUserCog,
  FaSignOutAlt,
} from "react-icons/fa";

const StaffDashboard = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    totalCustomers: 0,
    totalPackages: 0,
    activeDevices: 0,
    userRole: "Staff",
  });
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);

      // Fetch dashboard stats
      const statsResponse = await axiosInstance.get("/admin/dashboard/stats");
      setStats(statsResponse.data);

      // Fetch user profile
      const profileResponse = await axiosInstance.get("/admin/profile");
      setProfile(profileResponse.data);
    } catch (err) {
      console.error("Error fetching dashboard data:", err);
      console.log("Error response:", err.response?.data);
      console.log("Error status:", err.response?.status);

      // If authentication error, redirect to login
      if (err.response?.status === 401 || err.response?.status === 403) {
        const message = err.response?.data?.message || "Access denied";
        setError(`Access denied: ${message}`);
        // Don't auto-logout, let user see the error
      } else {
        setError("Failed to load dashboard data.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.clear();
    navigate("/admin/login");
  };

  if (loading) {
    return (
      <div className="loading-state">
        <p>Loading dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="error-container">
        <h3>Dashboard Error</h3>
        <p className="error-message">{error}</p>
        <button onClick={fetchDashboardData} className="btn btn-primary">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="staff-dashboard">
      <div className="dashboard-header">
        <h2>Staff Dashboard</h2>
        <p>Welcome, {profile?.fullname || "Staff Member"}!</p>
        <button onClick={handleLogout} className="logout-button">
          <FaSignOutAlt /> Logout
        </button>
      </div>

      <div className="dashboard-stats">
        <div className="stat-card">
          <div className="stat-icon">
            <FaUsers />
          </div>
          <div className="stat-content">
            <h3>{stats.totalCustomers}</h3>
            <p>Total Customers</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            <FaBox />
          </div>
          <div className="stat-content">
            <h3>{stats.totalPackages}</h3>
            <p>Active Packages</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            <FaWifi />
          </div>
          <div className="stat-content">
            <h3>{stats.activeDevices}</h3>
            <p>Active Devices</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            <FaUserCog />
          </div>
          <div className="stat-content">
            <h3>{stats.userRole}</h3>
            <p>Your Role</p>
          </div>
        </div>
      </div>

      <div className="staff-info">
        <div className="info-card">
          <h3>What you can do as Staff:</h3>
          <ul>
            <li>✅ View system statistics</li>
            <li>✅ View available packages</li>
            <li>✅ Access your profile</li>
            <li>❌ Manage customers (Agent+ required)</li>
            <li>❌ Allocate time (Manager+ required)</li>
            <li>❌ Manage packages (Admin required)</li>
          </ul>
        </div>

        {profile && (
          <div className="profile-card">
            <h3>Your Profile</h3>
            <p>
              <strong>Name:</strong> {profile.fullname}
            </p>
            <p>
              <strong>Email:</strong> {profile.email}
            </p>
            <p>
              <strong>Role:</strong>{" "}
              {profile.is_admin
                ? "Admin"
                : profile.is_manager
                ? "Manager"
                : profile.is_agent
                ? "Agent"
                : "Staff"}
            </p>
            <p>
              <strong>Created:</strong>{" "}
              {new Date(profile.created_at).toLocaleDateString()}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default StaffDashboard;

import React, { useState, useEffect } from "react";
import axiosInstance from "../../api/axiosInstance";

const AnalyticsDashboard = () => {
  const [analytics, setAnalytics] = useState(null);
  const [realtimeMetrics, setRealtimeMetrics] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [timePeriod, setTimePeriod] = useState(7);

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      setError("");

      const [dashboardResponse, realtimeResponse, packagesResponse] =
        await Promise.all([
          axiosInstance.get(`/admin/analytics/dashboard?days=${timePeriod}`),
          axiosInstance.get("/admin/analytics/realtime-metrics"),
          axiosInstance.get(`/admin/analytics/packages?days=${timePeriod}`),
        ]);

      if (dashboardResponse.data.success) {
        setAnalytics(dashboardResponse.data.data);
      }

      if (realtimeResponse.data.success) {
        setRealtimeMetrics(realtimeResponse.data.data);
      }

      if (packagesResponse.data.success) {
        setPackageAnalytics(packagesResponse.data.data);
      }
    } catch (err) {
      console.error("Error fetching analytics:", err);
      setError("Failed to load analytics data");
    } finally {
      setLoading(false);
    }
  }, [timePeriod]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  // Auto-refresh every 30 seconds for real-time metrics
  useEffect(() => {
    const interval = setInterval(() => {
      fetchRealtimeMetrics();
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  const fetchRealtimeMetrics = async () => {
    try {
      const response = await axiosInstance.get(
        "/admin/analytics/realtime-metrics"
      );
      if (response.data.success) {
        setRealtimeMetrics(response.data.data);
      }
    } catch (err) {
      console.error("Error fetching realtime metrics:", err);
    }
  };

  const formatNumber = (num) => {
    return new Intl.NumberFormat().format(num || 0);
  };

  const formatCurrency = (amount) => {
    return `¢${formatNumber(parseFloat(amount || 0).toFixed(2))}`;
  };

  if (loading) {
    return (
      <div className="analytics-dashboard" style={{ padding: "2rem" }}>
        <div className="loading-state text-center">
          <div className="spinner mb-3"></div>
          <p>Loading analytics dashboard...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="analytics-dashboard" style={{ padding: "2rem" }}>
        <div className="alert alert-danger">
          <i className="fas fa-exclamation-triangle"></i> {error}
          <button
            onClick={fetchAnalytics}
            className="btn btn-sm btn-outline-danger ms-2"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="analytics-dashboard"
      style={{
        background:
          "linear-gradient(135deg, var(--primary-50) 0%, var(--secondary-50) 100%)",
        minHeight: "100vh",
        padding: "1.5rem",
      }}
    >
      <div style={{ maxWidth: "1600px", margin: "0 auto" }}>
        {/* Header */}
        <div
          className="card mb-4"
          style={{
            background:
              "linear-gradient(135deg, var(--primary-600), var(--primary-700))",
            border: "none",
            boxShadow: "0 8px 32px rgba(0,0,0,0.12)",
          }}
        >
          <div
            className="card-header"
            style={{ background: "transparent", border: "none" }}
          >
            <div className="d-flex justify-content-between align-items-center">
              <div>
                <h2
                  className="card-title d-flex align-items-center gap-3 mb-2"
                  style={{ color: "white" }}
                >
                  <div
                    className="p-2 rounded-circle"
                    style={{ background: "rgba(255,255,255,0.2)" }}
                  >
                    <i className="fas fa-chart-line fa-lg"></i>
                  </div>
                  Analytics & Business Intelligence Dashboard
                </h2>
                <p className="mb-0" style={{ color: "rgba(255,255,255,0.8)" }}>
                  Real-time insights into system performance, user activity, and
                  business metrics
                </p>
              </div>
              <div className="d-flex gap-3 align-items-center">
                <select
                  className="form-select"
                  value={timePeriod}
                  onChange={(e) => setTimePeriod(parseInt(e.target.value))}
                  style={{
                    minWidth: "140px",
                    background: "rgba(255,255,255,0.9)",
                    border: "none",
                  }}
                >
                  <option value={7}>Last 7 days</option>
                  <option value={30}>Last 30 days</option>
                  <option value={90}>Last 90 days</option>
                  <option value={365}>Last year</option>
                </select>
                <button
                  onClick={fetchAnalytics}
                  className="btn"
                  style={{
                    background: "rgba(255,255,255,0.2)",
                    color: "white",
                    border: "1px solid rgba(255,255,255,0.3)",
                    backdropFilter: "blur(10px)",
                  }}
                >
                  <i className="fas fa-sync-alt me-2"></i> Refresh
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Analytics Grid Dashboard - 4x3 Layout */}
        <div className="mb-5">
          <div className="row g-3">
            {/* Row 1 - 4 Cards */}
            <div className="col-4">
              <div
                className="card h-100"
                style={{
                  boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
                  border: "none",
                  borderRadius: "12px",
                }}
              >
                <div className="card-body p-4 text-center">
                  <div className="mb-4">
                    <div
                      className="d-inline-flex align-items-center justify-content-center rounded-circle mb-3"
                      style={{
                        width: "80px",
                        height: "80px",
                        backgroundColor: "#e8f5e8",
                        color: "#10b981",
                      }}
                    >
                      <i className="fas fa-server fa-2x"></i>
                    </div>
                  </div>
                  <h3
                    className="mb-3"
                    style={{ color: "#1f2937", fontWeight: "600" }}
                  >
                    System Analytics
                  </h3>
                  <p className="text-muted mb-4">
                    Monitor system status, server health, and real-time
                    performance metrics.
                  </p>

                  {/* System Metrics - Vertical Layout */}
                  <div className="d-flex flex-column gap-3 mb-4">
                    <div
                      className="p-3"
                      style={{
                        backgroundColor: "#f8fafc",
                        borderRadius: "8px",
                      }}
                    >
                      <div className="mb-2">
                        <i
                          className="fas fa-check-circle"
                          style={{ color: "#10b981", fontSize: "1.5rem" }}
                        ></i>
                      </div>
                      <h6
                        className="mb-1"
                        style={{ fontSize: "0.75rem", color: "#64748b" }}
                      >
                        System Status
                      </h6>
                      <h5
                        className="mb-0"
                        style={{ color: "#10b981", fontWeight: "700" }}
                      >
                        {realtimeMetrics.system_status?.status || "Online"}
                      </h5>
                    </div>
                    <div
                      className="p-3"
                      style={{
                        backgroundColor: "#f8fafc",
                        borderRadius: "8px",
                      }}
                    >
                      <div className="mb-2">
                        <i
                          className="fas fa-users"
                          style={{ color: "#3b82f6", fontSize: "1.5rem" }}
                        ></i>
                      </div>
                      <h6
                        className="mb-1"
                        style={{ fontSize: "0.75rem", color: "#64748b" }}
                      >
                        Online Users
                      </h6>
                      <h5
                        className="mb-0"
                        style={{ color: "#3b82f6", fontWeight: "700" }}
                      >
                        {formatNumber(
                          realtimeMetrics.online_users?.count || 0
                        )}
                      </h5>
                    </div>
                    <div
                      className="p-3"
                      style={{
                        backgroundColor: "#f8fafc",
                        borderRadius: "8px",
                      }}
                    >
                      <div className="mb-2">
                        <i
                          className="fas fa-laptop"
                          style={{ color: "#f59e0b", fontSize: "1.5rem" }}
                        ></i>
                      </div>
                      <h6
                        className="mb-1"
                        style={{ fontSize: "0.75rem", color: "#64748b" }}
                      >
                        Active Sessions
                      </h6>
                      <h5
                        className="mb-0"
                        style={{ color: "#f59e0b", fontWeight: "700" }}
                      >
                        {formatNumber(
                          realtimeMetrics.active_sessions?.count || 0
                        )}
                      </h5>
                    </div>
                    <div
                      className="p-3"
                      style={{
                        backgroundColor: "#f8fafc",
                        borderRadius: "8px",
                      }}
                    >
                      <div className="mb-2">
                        <i
                          className="fas fa-stopwatch"
                          style={{ color: "#0891b2", fontSize: "1.5rem" }}
                        ></i>
                      </div>
                      <h6
                        className="mb-1"
                        style={{ fontSize: "0.75rem", color: "#64748b" }}
                      >
                        Avg Duration
                      </h6>
                      <h5
                        className="mb-0"
                        style={{ color: "#0891b2", fontWeight: "700" }}
                      >
                        {analytics.sessions.avg_duration_minutes}min
                      </h5>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Column 2: Business Analytics */}
            <div className="col-4">
              <div
                className="card h-100"
                style={{
                  boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
                  border: "none",
                  borderRadius: "12px",
                }}
              >
                <div className="card-body p-4 text-center">
                  <div className="mb-4">
                    <div
                      className="d-inline-flex align-items-center justify-content-center rounded-circle mb-3"
                      style={{
                        width: "80px",
                        height: "80px",
                        backgroundColor: "#f0f9ff",
                        color: "#059669",
                      }}
                    >
                      <i className="fas fa-chart-line fa-2x"></i>
                    </div>
                  </div>
                  <h3
                    className="mb-3"
                    style={{ color: "#1f2937", fontWeight: "600" }}
                  >
                    Business Analytics
                  </h3>
                  <p className="text-muted mb-4">
                    Track revenue, user engagement, and business performance
                    indicators.
                  </p>

                  {/* Business Metrics - Vertical Layout */}
                  <div className="d-flex flex-column gap-3 mb-4">
                    <div
                      className="p-3"
                      style={{
                        backgroundColor: "#f8fafc",
                        borderRadius: "8px",
                      }}
                    >
                      <div className="mb-2">
                        <i
                          className="fas fa-money-bill-wave"
                          style={{ color: "#059669", fontSize: "1.5rem" }}
                        ></i>
                      </div>
                      <h6
                        className="mb-1"
                        style={{ fontSize: "0.75rem", color: "#64748b" }}
                      >
                        Revenue
                      </h6>
                      <h5
                        className="mb-0"
                        style={{ color: "#059669", fontWeight: "700" }}
                      >
                        {formatCurrency(analytics.revenue.total_revenue)}
                      </h5>
                    </div>
                    <div
                      className="p-3"
                      style={{
                        backgroundColor: "#f8fafc",
                        borderRadius: "8px",
                      }}
                    >
                      <div className="mb-2">
                        <i
                          className="fas fa-user-friends"
                          style={{ color: "#8b5cf6", fontSize: "1.5rem" }}
                        ></i>
                      </div>
                      <h6
                        className="mb-1"
                        style={{ fontSize: "0.75rem", color: "#64748b" }}
                      >
                        Active Users
                      </h6>
                      <h5
                        className="mb-0"
                        style={{ color: "#8b5cf6", fontWeight: "700" }}
                      >
                        {formatNumber(analytics.users.active_users)}
                      </h5>
                    </div>
                    <div
                      className="p-3"
                      style={{
                        backgroundColor: "#f8fafc",
                        borderRadius: "8px",
                      }}
                    >
                      <div className="mb-2">
                        <i
                          className="fas fa-exchange-alt"
                          style={{ color: "#dc2626", fontSize: "1.5rem" }}
                        ></i>
                      </div>
                      <h6
                        className="mb-1"
                        style={{ fontSize: "0.75rem", color: "#64748b" }}
                      >
                        Success Rate
                      </h6>
                      <h5
                        className="mb-0"
                        style={{ color: "#dc2626", fontWeight: "700" }}
                      >
                        {analytics.transactions.success_rate}%
                      </h5>
                    </div>
                    <div
                      className="p-3"
                      style={{
                        backgroundColor: "#f8fafc",
                        borderRadius: "8px",
                      }}
                    >
                      <div className="mb-2">
                        <i
                          className="fas fa-chart-line"
                          style={{ color: "#ea580c", fontSize: "1.5rem" }}
                        ></i>
                      </div>
                      <h6
                        className="mb-1"
                        style={{ fontSize: "0.75rem", color: "#64748b" }}
                      >
                        Sessions
                      </h6>
                      <h5
                        className="mb-0"
                        style={{ color: "#ea580c", fontWeight: "700" }}
                      >
                        {formatNumber(analytics.users.total_sessions)}
                      </h5>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Column 3: Usage Analytics */}
            <div className="col-4">
              <div
                className="card h-100"
                style={{
                  boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
                  border: "none",
                  borderRadius: "12px",
                }}
              >
                <div className="card-body p-4 text-center">
                  <div className="mb-4">
                    <div
                      className="d-inline-flex align-items-center justify-content-center rounded-circle mb-3"
                      style={{
                        width: "80px",
                        height: "80px",
                        backgroundColor: "#fef3c7",
                        color: "#6366f1",
                      }}
                    >
                      <i className="fas fa-database fa-2x"></i>
                    </div>
                  </div>
                  <h3
                    className="mb-3"
                    style={{ color: "#1f2937", fontWeight: "600" }}
                  >
                    Usage Analytics
                  </h3>
                  <p className="text-muted mb-4">
                    Monitor data consumption, usage patterns, and resource
                    utilization.
                  </p>

                  {/* Usage Metrics */}
                  <div className="d-flex flex-column gap-3 mb-4">
                    <div
                      className="p-4"
                      style={{
                        backgroundColor: "#f8fafc",
                        borderRadius: "8px",
                      }}
                    >
                      <div className="mb-3">
                        <i
                          className="fas fa-database"
                          style={{ color: "#6366f1", fontSize: "2rem" }}
                        ></i>
                      </div>
                      <h6
                        className="mb-2"
                        style={{ fontSize: "0.9rem", color: "#64748b" }}
                      >
                        Total Data Consumed
                      </h6>
                      <h4
                        className="mb-1"
                        style={{ color: "#6366f1", fontWeight: "700" }}
                      >
                        {analytics.sessions.total_data_consumed_gb}GB
                      </h4>
                      <p
                        className="mb-0"
                        style={{ fontSize: "0.75rem", color: "#64748b" }}
                      >
                          Last {timePeriod} days
                        </p>
                      </div>
                    </div>
                    <div
                      className="p-3"
                      style={{
                        backgroundColor: "#f8fafc",
                        borderRadius: "8px",
                      }}
                    >
                      <div className="mb-2">
                        <i
                          className="fas fa-chart-pie"
                          style={{ color: "#10b981", fontSize: "1.5rem" }}
                        ></i>
                      </div>
                      <h6
                        className="mb-1"
                        style={{ fontSize: "0.75rem", color: "#64748b" }}
                      >
                        Avg/User
                      </h6>
                      <h5
                        className="mb-0"
                        style={{ color: "#10b981", fontWeight: "700" }}
                      >
                        {(
                          analytics.sessions.total_data_consumed_gb /
                          Math.max(analytics.users.active_users, 1)
                        ).toFixed(1)}
                        GB
                      </h5>
                    </div>
                    <div
                      className="p-3"
                      style={{
                        backgroundColor: "#f8fafc",
                        borderRadius: "8px",
                      }}
                    >
                      <div className="mb-2">
                        <i
                          className="fas fa-tachometer-alt"
                          style={{ color: "#f59e0b", fontSize: "1.5rem" }}
                        ></i>
                      </div>
                      <h6
                        className="mb-1"
                        style={{ fontSize: "0.75rem", color: "#64748b" }}
                      >
                        Peak Usage
                      </h6>
                      <h5
                        className="mb-0"
                        style={{ color: "#f59e0b", fontWeight: "700" }}
                      >
                        {Math.max(
                          realtimeMetrics.active_sessions?.count || 0,
                          1
                        )}
                      </h5>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Package Performance */}
        <div className="row">
          <div className="col-12">
            <div className="card">
              <div className="card-header">
                <h5 className="card-title d-flex align-items-center gap-2 mb-0">
                  <i
                    className="fas fa-chart-bar"
                    style={{ color: "var(--primary-600)" }}
                  ></i>
                  Package Performance Analysis
                </h5>
                <p className="mb-0 mt-1" style={{ color: "var(--gray-600)" }}>
                  Top performing packages by sales volume and revenue
                </p>
              </div>
              <div className="card-body">
                {packageAnalytics.length > 0 ? (
                  <div className="table-responsive">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Package Name</th>
                          <th>Price</th>
                          <th>Total Purchases</th>
                          <th>Total Revenue</th>
                          <th>Unique Customers</th>
                          <th>Performance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {packageAnalytics.slice(0, 10).map((pkg, index) => (
                          <tr key={index}>
                            <td style={{ fontWeight: "600" }}>
                              {pkg.package_name}
                            </td>
                            <td>{formatCurrency(pkg.package_price)}</td>
                            <td>
                              <span className="badge badge-primary">
                                {formatNumber(pkg.total_purchases)}
                              </span>
                            </td>
                            <td
                              style={{
                                fontWeight: "600",
                                color: "var(--success-600)",
                              }}
                            >
                              {formatCurrency(pkg.total_revenue)}
                            </td>
                            <td>{formatNumber(pkg.unique_customers)}</td>
                            <td>
                              <div className="d-flex align-items-center">
                                <div
                                  className="progress me-2"
                                  style={{ width: "60px", height: "8px" }}
                                >
                                  <div
                                    className="progress-bar"
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        (pkg.total_purchases /
                                          Math.max(
                                            ...packageAnalytics.map(
                                              (p) => p.total_purchases
                                            )
                                          )) *
                                          100
                                      )}%`,
                                      backgroundColor: "var(--primary-500)",
                                    }}
                                  ></div>
                                </div>
                                <small style={{ color: "var(--gray-600)" }}>
                                  #{index + 1}
                                </small>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <i
                      className="fas fa-chart-bar fa-3x mb-3"
                      style={{ color: "var(--gray-400)" }}
                    ></i>
                    <p style={{ color: "var(--gray-600)" }}>
                      No package data available for the selected period
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsDashboard;

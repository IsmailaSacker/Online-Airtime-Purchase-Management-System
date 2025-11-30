import React, { useState, useEffect } from "react";
import axiosInstance from "../../api/axiosInstance";

const AnalyticsDashboard = () => {
  const [analytics, setAnalytics] = useState(null);
  const [realtimeMetrics, setRealtimeMetrics] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [timePeriod, setTimePeriod] = useState(7);

  const formatNumber = (num) => {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + "M";
    if (num >= 1000) return (num / 1000).toFixed(1) + "K";
    return num?.toString() || "0";
  };

  const formatCurrency = (amount) => {
    return `¢${formatNumber(parseFloat(amount || 0).toFixed(2))}`;
  };

  // Analytics cards data array for easier mapping
  const analyticsCards = [
    {
      icon: "fas fa-users",
      title: "Total Users",
      value: analytics
        ? formatNumber(analytics?.users?.active_users || 0)
        : "0",
    },
    {
      icon: "fas fa-user-check",
      title: "Active Users",
      value: analytics
        ? formatNumber(analytics?.users?.active_users || 0)
        : "0",
    },
    {
      icon: "fas fa-clock",
      title: "Sessions",
      value: analytics
        ? formatNumber(analytics?.users?.total_sessions || 0)
        : "0",
    },
    {
      icon: "fas fa-chart-line",
      title: "Avg Duration",
      value: analytics
        ? `${Math.round(analytics?.sessions?.avg_duration_minutes || 0)}m`
        : "0m",
    },
    {
      icon: "fas fa-dollar-sign",
      title: "Revenue",
      value: analytics
        ? formatCurrency(analytics?.revenue?.total_revenue || 0)
        : "¢0",
    },
    {
      icon: "fas fa-box",
      title: "Packages",
      value: analytics
        ? formatNumber(analytics?.top_packages?.length || 0)
        : "0",
    },
    {
      icon: "fas fa-exchange-alt",
      title: "Transactions",
      value: analytics
        ? formatNumber(analytics?.transactions?.total || 0)
        : "0",
    },
    {
      icon: "fas fa-percentage",
      title: "Success Rate",
      value: analytics
        ? `${analytics?.transactions?.success_rate || 0}%`
        : "0%",
    },
    {
      icon: "fas fa-database",
      title: "Data Used",
      value: analytics
        ? `${analytics?.sessions?.total_data_consumed_gb || 0}GB`
        : "0GB",
    },
    {
      icon: "fas fa-server",
      title: "Server Status",
      value: realtimeMetrics?.server_status || "Online",
    },
    {
      icon: "fas fa-wifi",
      title: "Online Now",
      value: realtimeMetrics
        ? formatNumber(realtimeMetrics?.online_users?.count || 0)
        : "0",
    },
    {
      icon: "fas fa-tachometer-alt",
      title: "Peak Usage",
      value: realtimeMetrics
        ? formatNumber(
            Math.max(realtimeMetrics?.active_sessions?.count || 0, 1)
          )
        : "1",
    },
  ];

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      const response = await axiosInstance.get(
        `/admin/analytics/dashboard?days=${timePeriod}`
      );
      if (response.data.success) {
        setAnalytics(response.data.data);
      } else {
        setError("Failed to load analytics data");
      }
      setError(null);
    } catch (err) {
      console.error("Error fetching analytics:", err);
      setError(err.response?.data?.message || "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  };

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

  useEffect(() => {
    fetchAnalytics();
    fetchRealtimeMetrics();

    const interval = setInterval(() => {
      fetchRealtimeMetrics();
    }, 30000);

    return () => clearInterval(interval);
  }, [timePeriod]); // eslint-disable-line react-hooks/exhaustive-deps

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
            className="btn btn-sm btn-primary ms-3"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="analytics-dashboard"
      style={{
        padding: "1.5rem",
      }}
    >
      <div style={{ maxWidth: "1600px", margin: "0 auto" }}>
        {/* Header */}
        <div
          className="card mb-4"
          style={{
            background: "white",
            border: "1px solid #e5e7eb",
            borderRadius: "16px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
          }}
        >
          <div className="card-body p-4">
            <div className="d-flex justify-content-between align-items-center">
              <div>
                <h2
                  className="mb-2"
                  style={{ color: "#1f2937", fontWeight: "700" }}
                >
                  📊 Analytics Dashboard
                </h2>
                <p className="mb-0" style={{ color: "#6b7280" }}>
                  Real-time insights and performance metrics
                </p>
              </div>
              <div className="d-flex gap-3 align-items-center">
                <select
                  value={timePeriod}
                  onChange={(e) => setTimePeriod(Number(e.target.value))}
                  className="form-select"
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
                  className="btn btn-primary"
                  style={{
                    background: "var(--primary-600)",
                    border: "none",
                    borderRadius: "8px",
                  }}
                >
                  <i className="fas fa-sync-alt me-2"></i>Refresh
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Analytics Grid - Fixed 4x3 Layout */}
        <div className="container-fluid px-0">
          <div className="row g-4 m-0">
            {analyticsCards.map((card, index) => (
              <div
                key={index}
                className="col-3"
                style={{
                  minWidth: "25%",
                  maxWidth: "25%",
                  paddingLeft: "1rem",
                  paddingRight: "1rem",
                  marginBottom: "1.5rem",
                }}
              >
                <div
                  className="card h-100"
                  style={{
                    backgroundColor: "white",
                    color: "#333",
                    borderRadius: "12px",
                    border: "1px solid #e5e7eb",
                    minHeight: "140px",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
                  }}
                >
                  <div className="card-body p-4 text-center d-flex flex-column justify-content-center">
                    <i
                      className={`${card.icon} fa-2x mb-3`}
                      style={{ color: "#2563eb" }}
                    ></i>
                    <h6
                      style={{
                        fontSize: "0.9rem",
                        color: "#6b7280",
                        marginBottom: "0.5rem",
                        fontWeight: "500",
                      }}
                    >
                      {card.title}
                    </h6>
                    <h4
                      style={{
                        fontWeight: "700",
                        margin: "0",
                        color: "#1f2937",
                      }}
                    >
                      {card.value}
                    </h4>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Package Performance Analysis Table */}
        {analytics?.top_packages && analytics.top_packages.length > 0 && (
          <div className="mt-5">
            <div
              className="card"
              style={{
                background: "white",
                border: "1px solid #e5e7eb",
                borderRadius: "16px",
                boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
              }}
            >
              <div
                className="card-header"
                style={{
                  backgroundColor: "#f8f9fa",
                  borderRadius: "16px 16px 0 0",
                }}
              >
                <h3
                  className="mb-0"
                  style={{
                    color: "#1f2937",
                    fontWeight: "700",
                    fontSize: "1.4rem",
                  }}
                >
                  📦 Top Performing Packages ({timePeriod} days)
                </h3>
                <p className="mb-0 mt-2" style={{ color: "#6b7280" }}>
                  Best selling packages ranked by total purchases and revenue
                </p>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover mb-0">
                    <thead style={{ backgroundColor: "#f1f5f9" }}>
                      <tr>
                        <th
                          style={{
                            padding: "1rem 1.5rem",
                            fontWeight: "600",
                            color: "#374151",
                            borderBottom: "2px solid #e5e7eb",
                          }}
                        >
                          Rank
                        </th>
                        <th
                          style={{
                            padding: "1rem 1.5rem",
                            fontWeight: "600",
                            color: "#374151",
                            borderBottom: "2px solid #e5e7eb",
                          }}
                        >
                          Package Name
                        </th>
                        <th
                          style={{
                            padding: "1rem 1.5rem",
                            fontWeight: "600",
                            color: "#374151",
                            borderBottom: "2px solid #e5e7eb",
                            textAlign: "center",
                          }}
                        >
                          Total Purchases
                        </th>
                        <th
                          style={{
                            padding: "1rem 1.5rem",
                            fontWeight: "600",
                            color: "#374151",
                            borderBottom: "2px solid #e5e7eb",
                            textAlign: "right",
                          }}
                        >
                          Revenue
                        </th>
                        <th
                          style={{
                            padding: "1rem 1.5rem",
                            fontWeight: "600",
                            color: "#374151",
                            borderBottom: "2px solid #e5e7eb",
                            textAlign: "center",
                          }}
                        >
                          Performance
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.top_packages.map((pkg, index) => {
                        const purchases = parseInt(pkg.total_purchases) || 0;
                        const revenue = parseFloat(pkg.revenue) || 0;
                        const maxPurchases = Math.max(
                          ...analytics.top_packages.map(
                            (p) => parseInt(p.total_purchases) || 0
                          )
                        );
                        const performancePercent =
                          maxPurchases > 0
                            ? (purchases / maxPurchases) * 100
                            : 0;

                        return (
                          <tr
                            key={index}
                            style={{
                              transition: "all 0.2s ease",
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.backgroundColor = "#f8fafc";
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor =
                                "transparent";
                            }}
                          >
                            <td
                              style={{
                                padding: "1rem 1.5rem",
                                verticalAlign: "middle",
                              }}
                            >
                              <div
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  width: "2rem",
                                  height: "2rem",
                                  borderRadius: "50%",
                                  backgroundColor:
                                    index === 0
                                      ? "#fef3c7"
                                      : index === 1
                                      ? "#e5e7eb"
                                      : "#f3f4f6",
                                  color:
                                    index === 0
                                      ? "#d97706"
                                      : index === 1
                                      ? "#6b7280"
                                      : "#9ca3af",
                                  fontWeight: "700",
                                  fontSize: "0.9rem",
                                }}
                              >
                                {index + 1}
                              </div>
                            </td>
                            <td
                              style={{
                                padding: "1rem 1.5rem",
                                verticalAlign: "middle",
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "0.75rem",
                                }}
                              >
                                <div
                                  style={{
                                    width: "8px",
                                    height: "8px",
                                    borderRadius: "50%",
                                    backgroundColor: "#2563eb",
                                  }}
                                ></div>
                                <span
                                  style={{
                                    fontWeight: "600",
                                    color: "#1f2937",
                                  }}
                                >
                                  {pkg.package_name}
                                </span>
                              </div>
                            </td>
                            <td
                              style={{
                                padding: "1rem 1.5rem",
                                textAlign: "center",
                                verticalAlign: "middle",
                              }}
                            >
                              <span
                                style={{
                                  fontWeight: "700",
                                  color: "#059669",
                                  fontSize: "1.1rem",
                                }}
                              >
                                {formatNumber(purchases)}
                              </span>
                            </td>
                            <td
                              style={{
                                padding: "1rem 1.5rem",
                                textAlign: "right",
                                verticalAlign: "middle",
                              }}
                            >
                              <span
                                style={{
                                  fontWeight: "700",
                                  color: "#1f2937",
                                  fontSize: "1.1rem",
                                }}
                              >
                                {formatCurrency(revenue)}
                              </span>
                            </td>
                            <td
                              style={{
                                padding: "1rem 1.5rem",
                                textAlign: "center",
                                verticalAlign: "middle",
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "0.5rem",
                                }}
                              >
                                <div
                                  style={{
                                    flex: 1,
                                    height: "8px",
                                    backgroundColor: "#f1f5f9",
                                    borderRadius: "4px",
                                    overflow: "hidden",
                                  }}
                                >
                                  <div
                                    style={{
                                      width: `${performancePercent}%`,
                                      height: "100%",
                                      backgroundColor:
                                        performancePercent > 80
                                          ? "#059669"
                                          : performancePercent > 60
                                          ? "#d97706"
                                          : "#6b7280",
                                      borderRadius: "4px",
                                      transition: "width 0.3s ease",
                                    }}
                                  ></div>
                                </div>
                                <span
                                  style={{
                                    fontSize: "0.85rem",
                                    fontWeight: "600",
                                    color: "#6b7280",
                                    minWidth: "40px",
                                  }}
                                >
                                  {Math.round(performancePercent)}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AnalyticsDashboard;

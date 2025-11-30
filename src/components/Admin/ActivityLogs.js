import React, { useState, useEffect, useCallback } from "react";
import axiosInstance from "../../api/axiosInstance";
import jsPDF from "jspdf";
import "jspdf-autotable";

const ActivityLogs = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    userType: "",
    activityCategory: "",
    riskLevel: "",
    isSuspicious: "",
    startDate: "",
    endDate: "",
    page: 1,
    limit: 10,
  });
  const [searchFilters, setSearchFilters] = useState({
    userType: "",
    activityCategory: "",
    riskLevel: "",
    isSuspicious: "",
    startDate: "",
    endDate: "",
  });
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [securitySummary, setSecuritySummary] = useState(null);

  const fetchSecuritySummary = useCallback(async () => {
    try {
      const response = await axiosInstance.get("/logs/security-summary?days=7");
      if (response.data.success) {
        setSecuritySummary(response.data.data);
      }
    } catch (err) {
      console.error("Error fetching security summary:", err);
    }
  }, []);

  const fetchActivityLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const queryParams = new URLSearchParams();
      Object.keys(filters).forEach((key) => {
        if (filters[key] && filters[key] !== "") {
          queryParams.append(key, filters[key]);
        }
      });

      const response = await axiosInstance.get(
        `/logs/activities?${queryParams}`
      );

      if (response.data.success) {
        setLogs(response.data.data);
        setTotalCount(response.data.total || 0);
        setTotalPages(
          Math.ceil((response.data.total || 0) / (Number(filters.limit) || 10))
        );
      }
    } catch (err) {
      console.error("Error fetching activity logs:", err);
      setError("Failed to fetch activity logs");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchActivityLogs();
  }, [fetchActivityLogs]);

  useEffect(() => {
    fetchSecuritySummary();
  }, [fetchSecuritySummary]);

  const handleSearchFiltersChange = (field, value) => {
    setSearchFilters((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const executeSearch = useCallback(() => {
    setFilters((prev) => ({
      ...prev,
      ...searchFilters,
      page: 1, // Reset to first page when searching
    }));
  }, [searchFilters]);

  const clearFilters = useCallback(() => {
    const resetFilters = {
      userType: "",
      activityCategory: "",
      riskLevel: "",
      isSuspicious: "",
      startDate: "",
      endDate: "",
    };
    setSearchFilters(resetFilters);
    setFilters((prev) => ({
      ...prev,
      ...resetFilters,
      page: 1,
    }));
  }, []);

  const handlePageChange = useCallback(
    (direction) => {
      setFilters((prev) => {
        const newPage = direction === "next" ? prev.page + 1 : prev.page - 1;
        const validPage = Math.max(1, Math.min(newPage, totalPages));

        // Only update if page actually changes
        if (validPage === prev.page) {
          return prev;
        }

        return {
          ...prev,
          page: validPage,
        };
      });
    },
    [totalPages]
  );

  const handleFilterChange = (field, value) => {
    // For all filter changes except pagination, reset to first page
    setFilters((prev) => ({
      ...prev,
      [field]: value,
      page: field === "page" ? Math.max(1, Number(value) || 1) : 1,
    }));
  };

  const getRiskLevelColor = (level) => {
    const colors = {
      low: "#28a745",
      medium: "#ffc107",
      high: "#fd7e14",
      critical: "#dc3545",
    };
    return colors[level] || "#6c757d";
  };

  const getCategoryColor = (category) => {
    const colors = {
      auth: "#007bff",
      purchase: "#28a745",
      admin: "#6f42c1",
      customer: "#17a2b8",
      system: "#6c757d",
      security: "#dc3545",
    };
    return colors[category] || "#6c757d";
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  // Helper function to escape CSV values
  const escapeCSVValue = (value) => {
    if (value === null || value === undefined) return "";
    const stringValue = String(value);
    // If value contains comma, quote, or newline, wrap in quotes and escape internal quotes
    if (
      stringValue.includes(",") ||
      stringValue.includes('"') ||
      stringValue.includes("\n")
    ) {
      return `"${stringValue.replace(/"/g, '""')}"`;
    }
    return stringValue;
  };

  // Get current search description for export filenames
  const getSearchDescription = (isCurrentSearch = true) => {
    if (!isCurrentSearch) return "all_logs";

    // Use the actual applied filters (not searchFilters which are just the form values)
    const activeFilters = Object.keys(filters).filter(
      (key) =>
        key !== "page" && key !== "limit" && filters[key] && filters[key] !== ""
    );

    if (activeFilters.length === 0) return "all_current_logs";

    const descriptions = [];
    if (filters.userType) descriptions.push(`user_${filters.userType}`);
    if (filters.activityCategory)
      descriptions.push(`category_${filters.activityCategory}`);
    if (filters.riskLevel) descriptions.push(`risk_${filters.riskLevel}`);
    if (filters.isSuspicious === "true") descriptions.push("suspicious_only");
    if (filters.startDate) descriptions.push(`from_${filters.startDate}`);
    if (filters.endDate) descriptions.push(`to_${filters.endDate}`);

    return descriptions.join("_") || "filtered_logs";
  };

  const fetchLogsForExport = async (isCurrentSearch = true) => {
    try {
      const queryParams = new URLSearchParams();

      if (isCurrentSearch) {
        // Export current search results - use current applied filters
        Object.keys(filters).forEach((key) => {
          if (
            key !== "page" &&
            key !== "limit" &&
            filters[key] &&
            filters[key] !== ""
          ) {
            queryParams.append(key, filters[key]);
          }
        });
        queryParams.set("limit", 50000); // Large limit for current search
      } else {
        // Export all data (no filters at all)
        queryParams.set("limit", 50000); // Very large limit for all data
      }

      console.log("Export query params:", queryParams.toString());

      const response = await axiosInstance.get(
        `/logs/activities?${queryParams}`
      );

      if (response.data.success) {
        return response.data.data;
      }
      throw new Error("Failed to fetch logs");
    } catch (err) {
      console.error("Error fetching logs for export:", err);
      throw err;
    }
  };

  const exportCSV = async (isCurrentSearch = true) => {
    try {
      const logsData = await fetchLogsForExport(isCurrentSearch);

      // CSV Headers
      const headers = [
        "Date",
        "User Type",
        "Phone",
        "User Role",
        "Action",
        "Category",
        "Risk Level",
        "IP Address",
        "Status",
        "Suspicious",
        "Resource Type",
        "Resource ID",
      ];

      // CSV Data rows
      const rows = logsData.map((log) => [
        escapeCSVValue(formatDate(log.created_at)),
        escapeCSVValue(log.user_type),
        escapeCSVValue(log.user_phone || ""),
        escapeCSVValue(log.user_role || ""),
        escapeCSVValue(log.action),
        escapeCSVValue(log.activity_category),
        escapeCSVValue(log.risk_level),
        escapeCSVValue(log.ip_address || ""),
        escapeCSVValue(log.response_status || ""),
        escapeCSVValue(log.is_suspicious ? "Yes" : "No"),
        escapeCSVValue(log.resource_type || ""),
        escapeCSVValue(log.resource_id || ""),
      ]);

      // Combine headers and data
      const csvContent = [
        headers.join(","),
        ...rows.map((row) => row.join(",")),
      ].join("\n");

      // Create and download the file
      const blob = new Blob([csvContent], {
        type: "text/csv;charset=utf-8;",
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;

      const searchDesc = getSearchDescription(isCurrentSearch);
      const timestamp = new Date().toISOString().split("T")[0];
      a.download = `activity_logs_${searchDesc}_${timestamp}.csv`;

      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      const exportType = isCurrentSearch ? "search results" : "all logs";
      console.log(
        `✅ Exported ${logsData.length} activity log records (${exportType}) to CSV`
      );
      alert(
        `Successfully exported ${logsData.length} ${exportType} records to CSV!`
      );
    } catch (err) {
      console.error("Error exporting CSV:", err);
      alert("Failed to export CSV. Please try again.");
    }
  };

  const exportPDF = async (isCurrentSearch = true) => {
    try {
      console.log("Starting PDF export, isCurrentSearch:", isCurrentSearch);

      // Test basic PDF creation first
      try {
        console.log("Testing jsPDF creation...");
        const testPdf = new jsPDF();
        console.log("Basic jsPDF creation successful");
      } catch (pdfErr) {
        console.error("jsPDF creation failed:", pdfErr);
        throw new Error(
          "jsPDF library initialization failed: " + pdfErr.message
        );
      }

      const logsData = await fetchLogsForExport(isCurrentSearch);
      console.log("Got logs data for PDF:", logsData.length, "records");

      // Create new PDF document
      console.log("Creating jsPDF instance...");
      const pdf = new jsPDF("l", "mm", "a4"); // landscape orientation
      console.log("PDF instance created successfully");

      // Check if autoTable is available and try to load it dynamically if not
      console.log("Checking autoTable availability...");
      if (typeof pdf.autoTable !== "function") {
        console.log("autoTable not available, trying dynamic import...");
        try {
          await import("jspdf-autotable");
          console.log("Dynamic import of jspdf-autotable completed");

          // Check again after dynamic import
          if (typeof pdf.autoTable !== "function") {
            console.error(
              "pdf.autoTable is still not a function after dynamic import"
            );
            console.log(
              "Available PDF methods:",
              Object.getOwnPropertyNames(pdf)
            );
            throw new Error("jsPDF AutoTable plugin failed to load");
          }
        } catch (importErr) {
          console.error("Dynamic import failed:", importErr);
          throw new Error(
            "Failed to load jsPDF AutoTable plugin: " + importErr.message
          );
        }
      }
      console.log("autoTable function is available");

      // Add title
      const searchDesc = isCurrentSearch
        ? "Current Search Results"
        : "All Activity Logs";
      pdf.setFontSize(16);
      pdf.setFont(undefined, "bold");
      pdf.text(`Activity Logs Report - ${searchDesc}`, 20, 20);

      // Add generation info
      pdf.setFontSize(10);
      pdf.setFont(undefined, "normal");
      pdf.text(`Generated on: ${new Date().toLocaleString()}`, 20, 30);
      pdf.text(`Total Records: ${logsData.length}`, 20, 35);

      // Add filter info if current search
      let hasFilters = false;
      if (isCurrentSearch) {
        const activeFilters = Object.keys(filters).filter(
          (key) =>
            key !== "page" &&
            key !== "limit" &&
            filters[key] &&
            filters[key] !== ""
        );
        hasFilters = activeFilters.length > 0;

        if (hasFilters) {
          let yPos = 40;
          pdf.text("Applied Filters:", 20, yPos);
          yPos += 5;

          activeFilters.forEach((key) => {
            pdf.text(
              `• ${key.replace(/([A-Z])/g, " $1").toLowerCase()}: ${
                filters[key]
              }`,
              25,
              yPos
            );
            yPos += 4;
          });
        }
      }

      // Prepare table data
      const tableHeaders = [
        "Date/Time",
        "User Type",
        "Phone",
        "Action",
        "Category",
        "Risk",
        "Status",
        "Suspicious",
      ];

      const tableData = logsData.map((log) => [
        formatDate(log.created_at),
        log.user_type || "",
        log.user_phone || "",
        log.action || "",
        log.activity_category || "",
        log.risk_level || "",
        log.response_status || "",
        log.is_suspicious ? "Yes" : "No",
      ]);

      // Add table using text-based approach if autoTable fails
      if (typeof pdf.autoTable === "function") {
        // Use autoTable if available
        pdf.autoTable({
          head: [tableHeaders],
          body: tableData,
          startY: hasFilters ? 65 : 45,
          styles: {
            fontSize: 8,
            cellPadding: 2,
          },
          headStyles: {
            fillColor: [59, 130, 246], // Primary blue color
            textColor: 255,
            fontSize: 9,
            fontStyle: "bold",
          },
          alternateRowStyles: {
            fillColor: [249, 250, 251], // Light gray
          },
          columnStyles: {
            0: { cellWidth: 35 }, // Date/Time
            1: { cellWidth: 20 }, // User Type
            2: { cellWidth: 25 }, // Phone
            3: { cellWidth: 35 }, // Action
            4: { cellWidth: 20 }, // Category
            5: { cellWidth: 15 }, // Risk
            6: { cellWidth: 15 }, // Status
            7: { cellWidth: 15 }, // Suspicious
          },
          didParseCell: function (data) {
            // Color code risk levels
            if (data.column.index === 5 && data.section === "body") {
              const risk = data.cell.raw;
              switch (risk) {
                case "critical":
                  data.cell.styles.textColor = [220, 53, 69]; // Red
                  break;
                case "high":
                  data.cell.styles.textColor = [253, 126, 20]; // Orange
                  break;
                case "medium":
                  data.cell.styles.textColor = [255, 193, 7]; // Yellow
                  break;
                case "low":
                  data.cell.styles.textColor = [40, 167, 69]; // Green
                  break;
              }
            }

            // Highlight suspicious activities
            if (
              data.column.index === 7 &&
              data.section === "body" &&
              data.cell.raw === "Yes"
            ) {
              data.cell.styles.fillColor = [254, 242, 242]; // Light red background
              data.cell.styles.textColor = [220, 53, 69]; // Red text
            }
          },
          margin: { top: 20, left: 20, right: 20 },
        });
      } else {
        // Fallback to simple text-based table
        console.log("Using fallback text-based table");
        let yPos = hasFilters ? 65 : 45;

        // Add headers
        pdf.setFontSize(10);
        pdf.setFont(undefined, "bold");
        const headerText = tableHeaders.join(" | ");
        pdf.text(headerText, 20, yPos);
        yPos += 8;

        // Add separator line
        pdf.line(20, yPos, 277, yPos); // A4 landscape width
        yPos += 5;

        // Add data rows
        pdf.setFont(undefined, "normal");
        pdf.setFontSize(8);

        tableData.slice(0, 50).forEach((row, index) => {
          // Limit to 50 rows for simple format
          if (yPos > 190) {
            // Check if we need a new page
            pdf.addPage();
            yPos = 20;
          }

          const rowText = row.join(" | ");
          pdf.text(rowText, 20, yPos);
          yPos += 6;
        });

        if (tableData.length > 50) {
          yPos += 5;
          pdf.text(
            `... and ${tableData.length - 50} more records (total: ${
              tableData.length
            })`,
            20,
            yPos
          );
        }
      }

      // Add footer with page numbers
      const pageCount = pdf.internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        pdf.setPage(i);
        pdf.setFontSize(8);
        pdf.text(
          `Page ${i} of ${pageCount}`,
          pdf.internal.pageSize.width - 30,
          pdf.internal.pageSize.height - 10
        );
      }

      // Save the PDF
      console.log("Saving PDF...");
      const searchDesc2 = getSearchDescription(isCurrentSearch);
      const timestamp = new Date().toISOString().split("T")[0];
      const filename = `activity_logs_${searchDesc2}_${timestamp}.pdf`;
      console.log("PDF filename:", filename);

      pdf.save(filename);

      const exportType = isCurrentSearch ? "search results" : "all logs";
      console.log(
        `✅ Exported ${logsData.length} activity log records (${exportType}) to PDF`
      );
      alert(
        `Successfully exported ${logsData.length} ${exportType} records to PDF!`
      );
    } catch (err) {
      console.error("Error exporting PDF:", err);
      alert("Failed to export PDF. Please try again.");
    }
  };

  return (
    <div
      className="activity-logs p-6"
      style={{
        background:
          "linear-gradient(135deg, var(--primary-50) 0%, var(--secondary-50) 100%)",
        minHeight: "100vh",
      }}
    >
      <div style={{ maxWidth: "1400px", margin: "0 auto" }}>
        <div className="card mb-6">
          <div className="card-header">
            <div className="d-flex justify-content-between align-items-center">
              <div>
                <h2 className="card-title d-flex align-items-center gap-2">
                  <i
                    className="fas fa-clipboard-list"
                    style={{ color: "var(--primary-600)" }}
                  ></i>
                  Activity Monitoring & Security Logs
                </h2>
                <p className="mb-0" style={{ color: "var(--gray-600)" }}>
                  Monitor system activities and security events
                </p>
              </div>
              <div className="d-flex flex-wrap gap-2">
                {/* Export Current Search Results */}
                <div className="d-flex gap-1">
                  <button
                    onClick={() => exportCSV(true)}
                    className="btn btn-success btn-sm"
                    title="Export current search results to CSV"
                  >
                    <i className="fas fa-file-csv"></i> CSV (Search)
                  </button>
                  <button
                    onClick={() => exportPDF(true)}
                    className="btn btn-danger btn-sm"
                    title="Export current search results to PDF"
                  >
                    <i className="fas fa-file-pdf"></i> PDF (Search)
                  </button>
                </div>

                {/* Export All Data */}
                <div className="d-flex gap-1">
                  <button
                    onClick={() => exportCSV(false)}
                    className="btn btn-warning btn-sm"
                    title="Export all activity logs to CSV"
                  >
                    <i className="fas fa-download"></i> All CSV
                  </button>
                  <button
                    onClick={() => exportPDF(false)}
                    className="btn"
                    style={{
                      background:
                        "linear-gradient(135deg, var(--secondary-600), var(--secondary-700))",
                      color: "white",
                    }}
                    title="Export all activity logs to PDF"
                  >
                    <i className="fas fa-download"></i> All PDF
                  </button>
                </div>

                {/* Refresh Button */}
                <button
                  onClick={fetchActivityLogs}
                  className="btn btn-primary btn-sm"
                  title="Refresh activity logs"
                >
                  <i className="fas fa-sync-alt"></i> Refresh
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Security Summary */}
        {securitySummary && (
          <div className="card mb-6">
            <div className="card-header">
              <h3 className="card-title d-flex align-items-center gap-2">
                <i
                  className="fas fa-chart-pie"
                  style={{ color: "var(--success-600)" }}
                ></i>
                Security Overview (Last 7 Days)
              </h3>
            </div>
            <div className="card-body">
              <div className="d-flex flex-wrap gap-4">
                <div
                  className="card flex-1"
                  style={{
                    minWidth: "200px",
                    border: "2px solid var(--primary-200)",
                  }}
                >
                  <div className="card-body text-center">
                    <div
                      className="mb-2"
                      style={{ fontSize: "2rem", color: "var(--primary-600)" }}
                    >
                      📊
                    </div>
                    <h4 style={{ color: "var(--gray-700)" }}>
                      Total Activities
                    </h4>
                    <p
                      className="mb-0"
                      style={{
                        fontSize: "var(--font-size-2xl)",
                        fontWeight: "bold",
                        color: "var(--primary-600)",
                      }}
                    >
                      {securitySummary.overview.totalActivities}
                    </p>
                  </div>
                </div>

                <div
                  className="card flex-1"
                  style={{
                    minWidth: "200px",
                    border: "2px solid var(--error-200)",
                    background: "var(--error-50)",
                  }}
                >
                  <div className="card-body text-center">
                    <div
                      className="mb-2"
                      style={{ fontSize: "2rem", color: "var(--error-600)" }}
                    >
                      ⚠️
                    </div>
                    <h4 style={{ color: "var(--error-700)" }}>
                      Suspicious Activities
                    </h4>
                    <p
                      className="mb-1"
                      style={{
                        fontSize: "var(--font-size-2xl)",
                        fontWeight: "bold",
                        color: "var(--error-600)",
                      }}
                    >
                      {securitySummary.overview.totalSuspicious}
                    </p>
                    <p
                      className="mb-0"
                      style={{
                        color: "var(--error-600)",
                        fontSize: "var(--font-size-sm)",
                      }}
                    >
                      ({securitySummary.overview.suspiciousRate})
                    </p>
                  </div>
                </div>

                <div
                  className="card flex-1"
                  style={{
                    minWidth: "250px",
                    border: "2px solid var(--success-200)",
                  }}
                >
                  <div className="card-body">
                    <div className="text-center mb-3">
                      <div
                        className="mb-2"
                        style={{
                          fontSize: "2rem",
                          color: "var(--success-600)",
                        }}
                      >
                        📋
                      </div>
                      <h4 style={{ color: "var(--gray-700)" }}>Categories</h4>
                    </div>
                    <div className="d-flex flex-wrap gap-2 justify-content-center">
                      {Object.entries(securitySummary.categoryBreakdown).map(
                        ([category, stats]) => (
                          <div
                            key={category}
                            className="d-flex align-items-center gap-2 p-2"
                            style={{
                              background: "var(--gray-100)",
                              borderRadius: "var(--radius-lg)",
                              minWidth: "fit-content",
                            }}
                          >
                            <span
                              className="badge"
                              style={{
                                backgroundColor: getCategoryColor(category),
                                color: "white",
                                fontSize: "var(--font-size-xs)",
                              }}
                            >
                              {category}
                            </span>
                            <span
                              style={{
                                fontWeight: "600",
                                color: "var(--gray-700)",
                              }}
                            >
                              {stats.count}
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="card mb-6">
          <div className="card-header">
            <h3 className="card-title d-flex align-items-center gap-2">
              <i
                className="fas fa-filter"
                style={{ color: "var(--warning-600)" }}
              ></i>
              Advanced Filters
            </h3>
            <p className="mb-0" style={{ color: "var(--gray-600)" }}>
              Filter logs by user type, category, risk level, and date range
            </p>
          </div>
          <div className="card-body">
            <div className="d-flex flex-wrap gap-4 mb-4">
              <div className="form-group flex-1" style={{ minWidth: "200px" }}>
                <label className="form-label">User Type</label>
                <select
                  className="form-control form-select"
                  value={searchFilters.userType}
                  onChange={(e) =>
                    handleSearchFiltersChange("userType", e.target.value)
                  }
                >
                  <option value="">All User Types</option>
                  <option value="customer">Customer</option>
                  <option value="admin">Admin</option>
                  <option value="manager">Manager</option>
                  <option value="agent">Agent</option>
                  <option value="staff">Staff</option>
                  <option value="anonymous">Anonymous</option>
                </select>
              </div>

              <div className="form-group flex-1" style={{ minWidth: "200px" }}>
                <label className="form-label">Activity Category</label>
                <select
                  className="form-control form-select"
                  value={searchFilters.activityCategory}
                  onChange={(e) =>
                    handleSearchFiltersChange(
                      "activityCategory",
                      e.target.value
                    )
                  }
                >
                  <option value="">All Categories</option>
                  <option value="auth">Authentication</option>
                  <option value="purchase">Purchase</option>
                  <option value="admin">Admin Actions</option>
                  <option value="customer">Customer Actions</option>
                  <option value="system">System Events</option>
                  <option value="security">Security Events</option>
                </select>
              </div>

              <div className="form-group flex-1" style={{ minWidth: "150px" }}>
                <label className="form-label">Risk Level</label>
                <select
                  className="form-control form-select"
                  value={searchFilters.riskLevel}
                  onChange={(e) =>
                    handleSearchFiltersChange("riskLevel", e.target.value)
                  }
                >
                  <option value="">All Risk Levels</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>

              <div className="form-group flex-1" style={{ minWidth: "150px" }}>
                <label className="form-label">Activity Type</label>
                <select
                  className="form-control form-select"
                  value={searchFilters.isSuspicious}
                  onChange={(e) =>
                    handleSearchFiltersChange("isSuspicious", e.target.value)
                  }
                >
                  <option value="">All Activities</option>
                  <option value="true">Suspicious Only</option>
                  <option value="false">Normal Only</option>
                </select>
              </div>
            </div>

            <div className="d-flex flex-wrap gap-4 mb-4">
              <div className="form-group flex-1" style={{ minWidth: "200px" }}>
                <label className="form-label">Start Date</label>
                <input
                  type="date"
                  className="form-control"
                  value={searchFilters.startDate}
                  onChange={(e) =>
                    handleSearchFiltersChange("startDate", e.target.value)
                  }
                />
              </div>

              <div className="form-group flex-1" style={{ minWidth: "200px" }}>
                <label className="form-label">End Date</label>
                <input
                  type="date"
                  className="form-control"
                  value={searchFilters.endDate}
                  onChange={(e) =>
                    handleSearchFiltersChange("endDate", e.target.value)
                  }
                />
              </div>
            </div>

            <div className="d-flex gap-3">
              <button
                className="btn btn-primary"
                onClick={executeSearch}
                disabled={loading}
              >
                <i className="fas fa-search"></i>
                {loading ? " Searching..." : " Apply Filters"}
              </button>
              <button
                className="btn btn-secondary"
                onClick={clearFilters}
                disabled={loading}
              >
                <i className="fas fa-times"></i>
                Clear All Filters
              </button>
            </div>
          </div>
        </div>

        {/* Activity Logs Table */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title d-flex align-items-center gap-2">
              <i
                className="fas fa-list"
                style={{ color: "var(--secondary-600)" }}
              ></i>
              Activity Log Entries
              {totalCount > 0 && (
                <span className="badge badge-info ml-2">
                  {totalCount} total records
                </span>
              )}
            </h3>
          </div>

          {error && (
            <div className="card-body">
              <div className="alert alert-danger">
                <i className="fas fa-exclamation-triangle"></i> {error}
              </div>
            </div>
          )}

          {loading ? (
            <div className="card-body text-center p-6">
              <div className="spinner mb-3"></div>
              <p style={{ color: "var(--gray-600)" }}>
                Loading activity logs...
              </p>
            </div>
          ) : logs.length === 0 ? (
            <div className="card-body text-center p-6">
              <div
                className="mb-3"
                style={{ fontSize: "3rem", color: "var(--gray-400)" }}
              >
                📋
              </div>
              <h4 style={{ color: "var(--gray-600)" }}>
                No Activity Logs Found
              </h4>
              <p style={{ color: "var(--gray-500)" }}>
                Try adjusting your filters or check back later for new
                activities.
              </p>
            </div>
          ) : (
            <>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Timestamp</th>
                        <th>User</th>
                        <th>Action</th>
                        <th>Category</th>
                        <th>Risk</th>
                        <th>Status</th>
                        <th>IP Address</th>
                        <th>Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs.map((log) => (
                        <tr
                          key={log.id}
                          style={
                            log.is_suspicious
                              ? {
                                  backgroundColor: "var(--error-50)",
                                  borderLeft: "4px solid var(--error-500)",
                                }
                              : {}
                          }
                        >
                          <td
                            style={{
                              fontSize: "var(--font-size-sm)",
                              color: "var(--gray-600)",
                            }}
                          >
                            {formatDate(log.created_at)}
                          </td>
                          <td>
                            <div>
                              <div
                                style={{
                                  fontWeight: "600",
                                  color: "var(--gray-800)",
                                }}
                              >
                                {log.user_type}
                              </div>
                              {log.user_phone && (
                                <div
                                  style={{
                                    fontSize: "var(--font-size-sm)",
                                    color: "var(--gray-500)",
                                  }}
                                >
                                  {log.user_phone}
                                </div>
                              )}
                              {log.user_role && (
                                <span
                                  className="badge badge-secondary"
                                  style={{ fontSize: "var(--font-size-xs)" }}
                                >
                                  {log.user_role}
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            style={{
                              fontWeight: "500",
                              color: "var(--gray-700)",
                            }}
                          >
                            {log.action.replace(/_/g, " ")}
                          </td>
                          <td>
                            <span
                              className="badge"
                              style={{
                                backgroundColor: getCategoryColor(
                                  log.activity_category
                                ),
                                color: "white",
                              }}
                            >
                              {log.activity_category}
                            </span>
                          </td>
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              <span
                                className="badge"
                                style={{
                                  backgroundColor: getRiskLevelColor(
                                    log.risk_level
                                  ),
                                  color: "white",
                                }}
                              >
                                {log.risk_level}
                              </span>
                              {log.is_suspicious && (
                                <span
                                  title="Suspicious Activity"
                                  style={{ color: "var(--error-600)" }}
                                >
                                  ⚠️
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                log.response_status >= 200 &&
                                log.response_status < 300
                                  ? "badge-success"
                                  : log.response_status >= 400
                                  ? "badge-danger"
                                  : "badge-secondary"
                              }`}
                            >
                              {log.response_status || "-"}
                            </span>
                          </td>
                          <td
                            style={{
                              fontFamily: "monospace",
                              fontSize: "var(--font-size-sm)",
                              color: "var(--gray-600)",
                            }}
                          >
                            {log.ip_address || "-"}
                          </td>
                          <td>
                            {log.resource_type && (
                              <div
                                style={{
                                  fontSize: "var(--font-size-sm)",
                                  color: "var(--gray-500)",
                                }}
                              >
                                <div>{log.resource_type}</div>
                                <div style={{ fontFamily: "monospace" }}>
                                  {log.resource_id}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Pagination */}
              <div className="card-footer d-flex justify-content-between align-items-center">
                <div style={{ color: "var(--gray-600)" }}>
                  Showing {(filters.page - 1) * filters.limit + 1} to{" "}
                  {Math.min(filters.page * filters.limit, totalCount)} of{" "}
                  {totalCount} entries
                </div>
                <div className="d-flex gap-2">
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => handlePageChange("prev")}
                    disabled={filters.page <= 1 || loading}
                  >
                    <i className="fas fa-chevron-left"></i> Previous
                  </button>
                  <span
                    className="d-flex align-items-center px-3"
                    style={{ color: "var(--gray-600)" }}
                  >
                    Page {filters.page} of {totalPages}
                  </span>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => handlePageChange("next")}
                    disabled={filters.page >= totalPages || loading}
                  >
                    Next <i className="fas fa-chevron-right"></i>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ActivityLogs;

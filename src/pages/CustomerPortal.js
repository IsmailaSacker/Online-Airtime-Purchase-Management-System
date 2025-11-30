// /client/src/pages/CustomerPortal.js

import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import axiosInstance from "../api/axiosInstance";

// Helper function to convert binary buffer to UUID
const binaryToUuid = (binaryId) => {
  if (!binaryId || !binaryId.data) return null;
  try {
    const hex = Array.from(binaryId.data)
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(
      12,
      16
    )}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  } catch (error) {
    console.error("Error converting binary to UUID:", error);
    return null;
  }
};

// Helper function to format seconds (reused from Admin components)
const formatTime = (seconds) => {
  if (seconds === null || seconds === undefined) return "N/A";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours}h ${minutes}m`;
};

// Session management helpers
const SESSION_KEY = "airtime_active_session";
const SESSION_ID_KEY = "airtime_browser_session_id";

const generateSessionId = () => {
  // Check if we already have a session ID stored
  const existingId = localStorage.getItem(SESSION_ID_KEY);
  if (existingId) {
    return existingId;
  }

  // Generate new session ID if none exists
  const newId = Date.now().toString(36) + Math.random().toString(36).substr(2);
  localStorage.setItem(SESSION_ID_KEY, newId);
  return newId;
};

const setActiveSession = (deviceId, sessionId) => {
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      deviceId,
      sessionId,
      timestamp: Date.now(),
    })
  );
};

const getActiveSession = () => {
  const session = localStorage.getItem(SESSION_KEY);
  return session ? JSON.parse(session) : null;
};

const clearActiveSession = () => {
  localStorage.removeItem(SESSION_KEY);
  // Don't remove SESSION_ID_KEY as we want to keep using the same session ID
  return true;
};

function CustomerPortal() {
  // State declarations
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [purchaseHistory, setPurchaseHistory] = useState([]);
  const [sessionStatus, setSessionStatus] = useState({
    isActive: false,
    timeRemaining: 0,
    timeUsed: 0,
    initialTime: 0,
    lastUpdated: null,
    status: "INACTIVE",
  });
  const [purchaseLoading, setPurchaseLoading] = useState(false);
  const [browserSessionId] = useState(generateSessionId());
  const [isValidSession, setIsValidSession] = useState(true);

  // Hooks and constants
  const navigate = useNavigate();
  const userString = localStorage.getItem("user");
  const user = userString ? JSON.parse(userString) : null;
  const deviceId = user?.deviceId || null;
  const customerPhone = user?.phoneNumber || "";

  // Format customer info for display (hide customer ID for privacy)
  const formatCustomerInfo = () => {
    if (!customerPhone) return "Unknown Customer";

    // Show only phone number (hide middle digits for privacy)
    if (customerPhone.startsWith("+233") && customerPhone.length === 13) {
      return `${customerPhone.slice(0, 4)}***${customerPhone.slice(-3)}`;
    } else {
      return customerPhone;
    }
  };

  // Session management functions
  const fetchSessionStatus = useCallback(
    async (forceInactive = false) => {
      if (!deviceId) return;

      try {
        const response = await axiosInstance.get(`/device/${deviceId}/status`);
        console.log("Session status response:", response.data);

        if (!response.data) {
          console.error("No device status data received");
          return;
        }

        setSessionStatus((prevStatus) => {
          const data = response.data;
          // Calculate current session time if active
          let currentSessionTime = 0;
          if (data.status === "ACTIVE" && data.last_active_start_time) {
            currentSessionTime = Math.floor(
              (Date.now() - new Date(data.last_active_start_time).getTime()) /
                1000
            );
          }

          // Calculate total time used including current session
          const totalTimeUsed =
            data.time_consumed_seconds +
            (data.status === "ACTIVE" ? currentSessionTime : 0);

          const newStatus = {
            isActive: forceInactive ? false : data.status === "ACTIVE",
            timeRemaining: Math.max(
              0,
              data.initial_time_seconds - totalTimeUsed
            ),
            timeUsed: totalTimeUsed,
            initialTime: data.initial_time_seconds,
            lastUpdated: data.last_active_start_time,
            status: forceInactive ? "INACTIVE" : data.status,
          };

          console.log("Updated session status:", {
            previous: prevStatus,
            new: newStatus,
            serverResponse: data,
            forceInactive,
            currentSessionTime,
          });

          return newStatus;
        });
      } catch (err) {
        console.error("Error fetching session status:", err);
      }
    },
    [deviceId]
  );

  const startSession = useCallback(async () => {
    if (!deviceId) return;

    // Check if another tab/browser session is active
    const existingSession = getActiveSession();
    if (existingSession && existingSession.sessionId !== browserSessionId) {
      setError(
        "Another session is already active in a different tab or browser. Please close it first."
      );
      setIsValidSession(false);
      return;
    }

    try {
      // First register our browser session
      await axiosInstance.post(`/device/${deviceId}/browser-session`, {
        sessionId: browserSessionId,
        action: "start",
      });

      // Then try to start the session
      const startResponse = await axiosInstance.post(
        `/device/${deviceId}/start`,
        {
          browserSessionId,
        }
      );

      // If successful, update the device status
      if (startResponse.status === 200) {
        await axiosInstance.put(`/device/${deviceId}/status`, {
          status: "ACTIVE",
        });

        // Update local state
        setSessionStatus((prev) => ({
          ...prev,
          isActive: true,
          status: "ACTIVE",
        }));

        // Get fresh time values
        await fetchSessionStatus(false);
      }
    } catch (err) {
      console.error("Error starting session:", err);

      if (err.response?.status === 409) {
        // Active session exists on another device
        const activeDevice = err.response.data.activeDevice;
        const confirmLogout = window.confirm(
          `You have an active session on another device (${activeDevice.macAddress}). ` +
            `Would you like to end that session and start a new one here?`
        );

        if (confirmLogout) {
          try {
            // End the other session
            await axiosInstance.post(`/device/${activeDevice.id}/end-session`);

            // Try starting this session again
            await startSession();
          } catch (endError) {
            console.error("Error ending other session:", endError);
            alert("Failed to end other session. Please try again.");
          }
        }
      } else {
        alert("Failed to start session. Please try again.");
      }
    }
  }, [deviceId, browserSessionId, fetchSessionStatus]);

  const handleSessionEnd = useCallback(async () => {
    try {
      // First update the session state to stop the timer immediately
      setSessionStatus((prev) => ({
        ...prev,
        isActive: false,
        status: "INACTIVE",
      }));

      // Clear the active session marker but keep the session ID
      clearActiveSession();

      // Update time and device status in parallel
      await Promise.all([
        axiosInstance.post(`/device/${deviceId}/update-time`),
        axiosInstance.put(`/device/${deviceId}/status`, { status: "INACTIVE" }),
      ]);

      // Get latest status but force it to stay inactive
      await fetchSessionStatus(true);
    } catch (err) {
      console.error("Error ending session:", err);
      // If there's an error, still ensure the session is marked as inactive
      setSessionStatus((prev) => ({
        ...prev,
        isActive: false,
        status: "INACTIVE",
      }));
      // Still try to clear the browser session
      clearActiveSession(browserSessionId);
    }
  }, [deviceId, fetchSessionStatus, browserSessionId]);

  const fetchPackages = async () => {
    try {
      setLoading(true);
      const response = await axiosInstance.get("/purchase/packages");
      console.log("API Response:", response.data);
      setPackages(response.data);
    } catch (err) {
      console.error("Error loading packages:", err);
      setError("Failed to load packages.");
    } finally {
      setLoading(false);
    }
  };

  const fetchPurchaseHistory = async () => {
    try {
      const response = await axiosInstance.get("/purchase/history");
      setPurchaseHistory(response.data);
    } catch (err) {
      console.error("Error fetching purchase history:", err);
    }
  };

  // Handle purchase confirmation
  const handlePurchaseConfirmation = (
    packageId,
    price,
    packageName,
    timeSeconds
  ) => {
    const timeFormatted = formatTime(timeSeconds);
    const priceFormatted = parseFloat(price).toFixed(2);

    const confirmMessage =
      `Are you sure you want to purchase this package?\n\n` +
      `Package: ${packageName}\n` +
      `Duration: ${timeFormatted}\n` +
      `Price: ¢${priceFormatted}\n\n` +
      `This will immediately charge your account and add time to your internet balance.`;

    if (window.confirm(confirmMessage)) {
      handlePurchase(packageId, price);
    }
  };

  // Handle package purchase and payment
  const handlePurchase = async (packageId, price) => {
    if (!deviceId || !packageId) {
      setError("Missing required information. Please log in again.");
      return;
    }

    if (
      typeof packageId !== "string" ||
      !packageId.match(/^[0-9a-f-]{36}$/i) ||
      isNaN(parseFloat(price))
    ) {
      setError("Invalid package information.");
      return;
    }

    setPurchaseLoading(true);
    try {
      // Clear any previous errors
      setError("");

      console.log("Initiating purchase with:", {
        packageId,
        deviceId,
        price,
      });

      // Initiate purchase with camelCase fields and numeric values
      const purchaseResponse = await axiosInstance.post("/purchase/initiate", {
        packageId: packageId, // Send the UUID string as is
        deviceId,
        price: parseFloat(price),
      });

      if (!purchaseResponse.data || !purchaseResponse.data.transactionId) {
        setError("Purchase initiation failed - no transaction ID received");
        return;
      }

      const { transactionId } = purchaseResponse.data;

      // Validate deviceId format before proceeding
      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (!deviceId || !uuidRegex.test(deviceId)) {
        console.error("Invalid device ID format:", deviceId);
        setError("Invalid device ID format. Please log out and log in again.");
        return;
      }

      console.log("Purchase successful, processing payment with:", {
        transactionId,
        deviceId,
        packageId,
        price,
      });

      try {
        // Log the data we're about to send
        console.log("Sending webhook with data:", {
          transactionId,
          deviceId,
          validated: true,
        });

        // Send webhook with validated parameters
        const webhookResponse = await axiosInstance.post(
          `/purchase/webhook/payment-success`,
          {
            transactionId: transactionId.toString().trim(),
            deviceId: deviceId, // Already validated
          }
        );

        console.log("Webhook response:", webhookResponse);

        if (webhookResponse.status === 200) {
          // Update session and purchase history
          await Promise.all([
            fetchSessionStatus(false),
            fetchPurchaseHistory(),
          ]);

          // Show success message
          alert(
            "Purchase completed successfully! Your time has been credited. Click 'Start Session' to begin using your internet time."
          );

          // Do a final refresh after a short delay
          setTimeout(async () => {
            await fetchSessionStatus(false);
          }, 1000);
        } else {
          throw new Error(
            `Unexpected response from payment webhook: ${webhookResponse.status}`
          );
        }
      } catch (webhookError) {
        console.error("Error processing payment:", webhookError);

        // Extract detailed error message from server response if available
        const serverErrorMessage =
          webhookError.response?.data?.message ||
          webhookError.response?.data?.error ||
          webhookError.message;

        setError(
          `Payment processing failed: ${serverErrorMessage}. Please try again or contact support if the issue persists.`
        );

        // Log detailed error for debugging
        console.error("Webhook Error Details:", {
          status: webhookError.response?.status,
          statusText: webhookError.response?.statusText,
          data: webhookError.response?.data,
          message: webhookError.message,
          requestData: webhookError.config?.data,
        });

        // Try to refresh status anyway
        await fetchSessionStatus(false);
      }
    } catch (err) {
      console.error("Purchase error:", err);

      switch (err.response?.status) {
        case 401:
          setError("Your session has expired. Please log in again.");
          navigate("/customer/login");
          break;
        case 400:
          setError(err.response.data.message || "Invalid purchase request.");
          break;
        case 404:
          setError("Package not found. Please refresh and try again.");
          break;
        case 409:
          setError("You already have an active purchase in progress.");
          break;
        case 500:
          if (err.response?.data?.error?.includes("Data too long")) {
            setError(
              "Invalid device ID format. Please log out and log in again."
            );
          } else {
            setError("Server error. Please try again later.");
          }
          break;
        default:
          setError(
            err.response?.data?.message || "Purchase failed. Please try again."
          );
      }
    } finally {
      setPurchaseLoading(false);
    }
  };

  // Effect hooks
  useEffect(() => {
    let timer;
    let syncTimer;
    let sessionStartTime = sessionStatus.isActive ? Date.now() : null;

    const clearTimers = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      if (syncTimer) {
        clearInterval(syncTimer);
        syncTimer = null;
      }
    };

    // Only start timers if session is active and has remaining time
    if (sessionStatus.isActive && sessionStatus.timeRemaining > 0) {
      // Update countdown every second
      timer = setInterval(() => {
        setSessionStatus((prev) => {
          // Don't update if session is no longer active
          if (!prev.isActive) {
            clearTimers();
            return prev;
          }

          // Calculate elapsed time since session start
          const elapsedSeconds = Math.floor(
            (Date.now() - sessionStartTime) / 1000
          );
          const newTimeRemaining = Math.max(
            0,
            prev.initialTime - (prev.timeUsed + elapsedSeconds)
          );
          const newTimeUsed = prev.timeUsed + elapsedSeconds;

          // If time is exhausted, sync with server and stop timers
          if (newTimeRemaining <= 0) {
            clearTimers();
            fetchSessionStatus();
            return prev;
          }

          return {
            ...prev,
            timeRemaining: newTimeRemaining,
            timeUsed: newTimeUsed,
            lastUpdated: new Date().toISOString(),
          };
        });
      }, 1000);

      // Sync with server every 15 seconds to ensure accuracy
      syncTimer = setInterval(async () => {
        // Update consumed time on server
        try {
          await axiosInstance.post(`/device/${deviceId}/update-time`);
          await fetchSessionStatus(false);
          sessionStartTime = Date.now(); // Reset session start time after sync
        } catch (err) {
          console.error("Error syncing with server:", err);
        }
      }, 15000);
    } else {
      // Clear timers if session becomes inactive
      clearTimers();
    }

    // Cleanup function
    return () => {
      clearTimers();
    };
  }, [
    sessionStatus.isActive,
    sessionStatus.timeRemaining,
    deviceId,
    fetchSessionStatus,
  ]);

  // Browser session monitoring
  useEffect(() => {
    if (!deviceId) return;

    let sessionCheckInterval;
    let isMounted = true;

    const checkSession = async () => {
      if (!isMounted) return;

      try {
        // Only check session if we already have an active one
        const existingSession = getActiveSession();
        if (!existingSession) {
          return;
        }

        const response = await axiosInstance.post(
          `/device/${deviceId}/browser-session`,
          {
            sessionId: browserSessionId,
            action: "check",
          }
        );

        if (response.status === 200) {
          setIsValidSession(true);
          setError("");
        }
      } catch (err) {
        if (err.response?.status === 409) {
          // Only invalidate if we're not the active session
          const activeSessionInfo = err.response.data.activeSession;

          // If this is our session (same browser session ID), clear the error
          if (activeSessionInfo?.sessionId === browserSessionId) {
            setIsValidSession(true);
            setError("");
            setActiveSession(deviceId, browserSessionId);
          } else {
            setIsValidSession(false);
            setSessionStatus((prev) => ({
              ...prev,
              isActive: false,
              status: "INACTIVE",
            }));
            setError(
              "Another session is active in a different browser or tab. Please close other sessions first."
            );

            // End our session if we had one
            if (sessionStatus.isActive) {
              try {
                await handleSessionEnd();
              } catch (endError) {
                console.error("Error ending session:", endError);
              }
            }
          }
        }
      }
    };

    // Initial check
    checkSession();

    // Set up periodic checks
    sessionCheckInterval = setInterval(checkSession, 15000); // Check every 15 seconds

    return () => {
      isMounted = false;
      clearInterval(sessionCheckInterval);
      // Only end session if component is truly unmounting (not just refreshing)
      if (sessionStatus.isActive) {
        const beforeUnloadHandler = (event) => {
          axiosInstance
            .post(`/device/${deviceId}/browser-session`, {
              sessionId: browserSessionId,
              action: "end",
            })
            .catch(console.error);
        };
        window.addEventListener("beforeunload", beforeUnloadHandler);
        return () =>
          window.removeEventListener("beforeunload", beforeUnloadHandler);
      }
    };
  }, [browserSessionId, deviceId, sessionStatus.isActive, handleSessionEnd]);

  // Initial data fetch
  useEffect(() => {
    fetchPackages();
    if (deviceId) {
      // Only fetch history and current status
      fetchPurchaseHistory();
      // Get current status without activating
      fetchSessionStatus(true);
    }
  }, [deviceId, fetchSessionStatus]);

  const renderStatus = () => (
    <div className="card mb-6">
      <div className="card-header text-center">
        <h3 className="card-title d-flex align-items-center justify-content-center gap-2">
          <i
            className="fas fa-wifi"
            style={{ color: "var(--primary-600)" }}
          ></i>
          Session Control Center
        </h3>
      </div>
      <div className="card-body">
        {/* Session Countdown and Controls */}
        {sessionStatus.timeRemaining > 0 ? (
          <div className="text-center">
            <div
              className="mb-4 p-4"
              style={{
                background:
                  "linear-gradient(135deg, var(--primary-50), var(--secondary-50))",
                borderRadius: "var(--radius-xl)",
                border: "2px solid var(--primary-200)",
              }}
            >
              <div className="d-flex justify-content-center gap-4 mb-4">
                <div className="text-center">
                  <div
                    style={{
                      fontSize: "2rem",
                      fontWeight: "bold",
                      color: "var(--primary-600)",
                      fontFamily: "monospace",
                    }}
                  >
                    {Math.floor(sessionStatus.timeRemaining / 3600)
                      .toString()
                      .padStart(2, "0")}
                  </div>
                  <div
                    style={{
                      fontSize: "var(--font-size-sm)",
                      color: "var(--gray-600)",
                    }}
                  >
                    Hours
                  </div>
                </div>
                <div style={{ fontSize: "2rem", color: "var(--gray-400)" }}>
                  :
                </div>
                <div className="text-center">
                  <div
                    style={{
                      fontSize: "2rem",
                      fontWeight: "bold",
                      color: "var(--primary-600)",
                      fontFamily: "monospace",
                    }}
                  >
                    {Math.floor((sessionStatus.timeRemaining % 3600) / 60)
                      .toString()
                      .padStart(2, "0")}
                  </div>
                  <div
                    style={{
                      fontSize: "var(--font-size-sm)",
                      color: "var(--gray-600)",
                    }}
                  >
                    Minutes
                  </div>
                </div>
                <div style={{ fontSize: "2rem", color: "var(--gray-400)" }}>
                  :
                </div>
                <div className="text-center">
                  <div
                    style={{
                      fontSize: "2rem",
                      fontWeight: "bold",
                      color: "var(--primary-600)",
                      fontFamily: "monospace",
                    }}
                  >
                    {(sessionStatus.timeRemaining % 60)
                      .toString()
                      .padStart(2, "0")}
                  </div>
                  <div
                    style={{
                      fontSize: "var(--font-size-sm)",
                      color: "var(--gray-600)",
                    }}
                  >
                    Seconds
                  </div>
                </div>
              </div>
            </div>
            <div>
              {sessionStatus.isActive ? (
                <button
                  className="btn btn-danger btn-lg"
                  onClick={handleSessionEnd}
                >
                  <i className="fas fa-stop"></i>
                  End Session
                </button>
              ) : (
                <button
                  className="btn btn-success btn-lg"
                  onClick={startSession}
                >
                  <i className="fas fa-play"></i>
                  Start Session
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="text-center p-4">
            <div
              className="mb-4"
              style={{ fontSize: "4rem", color: "var(--gray-400)" }}
            >
              ⏰
            </div>
            <h4 style={{ color: "var(--gray-700)" }}>
              No Active Time Available
            </h4>
            <p style={{ color: "var(--gray-600)" }}>
              Purchase a package below to get started!
            </p>
          </div>
        )}
      </div>
    </div>
  );

  const handleLogout = async () => {
    try {
      // If we have an active session, end it properly
      if (sessionStatus.isActive) {
        await handleSessionEnd();
      }

      // End browser session if exists
      if (deviceId && browserSessionId) {
        await axiosInstance.post(`/device/${deviceId}/browser-session`, {
          sessionId: browserSessionId,
          action: "end",
        });
      }

      // Clear all storage except the browser session ID
      const savedSessionId = localStorage.getItem(SESSION_ID_KEY);
      localStorage.clear();
      // Restore the session ID for future use
      localStorage.setItem(SESSION_ID_KEY, savedSessionId);

      navigate("/customer/login");
    } catch (error) {
      console.error("Error during logout:", error);
      // Continue with logout even if there's an error
      localStorage.clear();
      navigate("/customer/login");
    }
  };

  if (loading) {
    return (
      <div
        className="d-flex justify-content-center align-items-center"
        style={{ minHeight: "100vh" }}
      >
        <div className="card p-6 text-center">
          <div className="spinner mb-4"></div>
          <p className="text-gray-600">Loading packages...</p>
        </div>
      </div>
    );
  }

  if (!isValidSession) {
    return (
      <div
        className="d-flex justify-content-center align-items-center"
        style={{ minHeight: "100vh" }}
      >
        <div className="card text-center" style={{ maxWidth: "400px" }}>
          <div className="card-header">
            <h2 className="card-title" style={{ color: "var(--error-600)" }}>
              ⚠️ Session Error
            </h2>
          </div>
          <div className="card-body">
            <div className="alert alert-danger">{error}</div>
            <button
              onClick={() => {
                window.location.reload();
              }}
              className="btn btn-primary"
            >
              Refresh Page
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="d-flex justify-content-center align-items-center"
        style={{ minHeight: "100vh" }}
      >
        <div className="card text-center" style={{ maxWidth: "400px" }}>
          <div className="card-body">
            <div className="alert alert-danger">Error: {error}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "linear-gradient(135deg, var(--primary-50) 0%, var(--secondary-50) 100%)",
      }}
    >
      <header
        className="card"
        style={{
          borderRadius: 0,
          marginBottom: 0,
          background:
            "linear-gradient(135deg, var(--primary-600), var(--primary-700))",
        }}
      >
        <div className="card-body d-flex justify-content-between align-items-center p-6">
          <div>
            <h1
              className="card-title mb-2"
              style={{ color: "white", fontSize: "var(--font-size-3xl)" }}
            >
              🌐 Welcome Back!
            </h1>
            <p
              className="mb-0 d-flex align-items-center gap-2"
              style={{ color: "rgba(255,255,255,0.8)" }}
            >
              <i className="fas fa-user-circle"></i>
              {formatCustomerInfo()}
            </p>
          </div>
          <div className="d-flex align-items-center gap-4">
            <button className="btn btn-secondary" onClick={handleLogout}>
              <i className="fas fa-sign-out-alt"></i>
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="p-6">
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div className="d-flex flex-wrap gap-4 mb-6">
            <div className="card flex-1" style={{ minWidth: "200px" }}>
              <div className="card-body text-center">
                <div
                  className="mb-3"
                  style={{ fontSize: "2rem", color: "var(--primary-600)" }}
                >
                  ⏰
                </div>
                <div
                  className="mb-2"
                  style={{
                    fontSize: "var(--font-size-lg)",
                    fontWeight: "bold",
                    color: "var(--gray-800)",
                  }}
                >
                  {formatTime(sessionStatus.timeRemaining)}
                </div>
                <div
                  style={{
                    color: "var(--gray-600)",
                    fontSize: "var(--font-size-sm)",
                  }}
                >
                  Time Remaining
                </div>
              </div>
            </div>

            <div className="card flex-1" style={{ minWidth: "200px" }}>
              <div className="card-body text-center">
                <div
                  className="mb-3"
                  style={{
                    fontSize: "2rem",
                    color:
                      sessionStatus.status === "ACTIVE"
                        ? "var(--success-600)"
                        : "var(--gray-500)",
                  }}
                >
                  📶
                </div>
                <div className="mb-2">
                  <span
                    className={`badge ${
                      sessionStatus.status === "ACTIVE"
                        ? "badge-success"
                        : "badge-secondary"
                    }`}
                  >
                    {sessionStatus.status}
                  </span>
                </div>
                <div
                  style={{
                    color: "var(--gray-600)",
                    fontSize: "var(--font-size-sm)",
                  }}
                >
                  Connection Status
                </div>
              </div>
            </div>

            <div className="card flex-1" style={{ minWidth: "200px" }}>
              <div className="card-body text-center">
                <div
                  className="mb-3"
                  style={{ fontSize: "2rem", color: "var(--warning-600)" }}
                >
                  📊
                </div>
                <div
                  className="mb-2"
                  style={{
                    fontSize: "var(--font-size-lg)",
                    fontWeight: "bold",
                    color: "var(--gray-800)",
                  }}
                >
                  {formatTime(sessionStatus.timeUsed)}
                </div>
                <div
                  style={{
                    color: "var(--gray-600)",
                    fontSize: "var(--font-size-sm)",
                  }}
                >
                  Time Used Today
                </div>
              </div>
            </div>
          </div>

          {renderStatus()}

          {purchaseHistory.length > 0 && (
            <div className="card mb-6">
              <div className="card-header">
                <h3 className="card-title d-flex align-items-center gap-2">
                  <i
                    className="fas fa-history"
                    style={{ color: "var(--success-600)" }}
                  ></i>
                  Recent Purchases
                </h3>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Package</th>
                        <th>Time</th>
                        <th>Price</th>
                        <th>Date</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {purchaseHistory
                        .sort(
                          (a, b) =>
                            new Date(b.created_at) - new Date(a.created_at)
                        ) // Sort by date, newest first
                        .slice(0, 5) // Take only the first 5
                        .map((purchase) => (
                          <tr key={purchase.transaction_id}>
                            <td style={{ fontWeight: "600" }}>
                              {purchase.package_name}
                            </td>
                            <td>
                              {formatTime(purchase.time_allocated_seconds)}
                            </td>
                            <td
                              style={{
                                fontWeight: "600",
                                color: "var(--success-600)",
                              }}
                            >
                              ¢ {purchase.price_paid}
                            </td>
                            <td style={{ color: "var(--gray-600)" }}>
                              {new Date(
                                purchase.created_at
                              ).toLocaleDateString()}
                            </td>
                            <td>
                              <span
                                className={`badge ${
                                  purchase.status.toLowerCase() === "completed"
                                    ? "badge-success"
                                    : purchase.status.toLowerCase() ===
                                      "pending"
                                    ? "badge-warning"
                                    : "badge-secondary"
                                }`}
                              >
                                {purchase.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          <div className="card">
            <div className="card-header">
              <h3 className="card-title d-flex align-items-center gap-2">
                <i
                  className="fas fa-shopping-cart"
                  style={{ color: "var(--warning-600)" }}
                ></i>
                Buy More Internet Time
              </h3>
              <p className="mb-0" style={{ color: "var(--gray-600)" }}>
                Choose from our available packages to extend your internet time
              </p>
            </div>
            <div className="card-body">
              {packages.length === 0 && (
                <div className="text-center p-4">
                  <div
                    className="mb-3"
                    style={{ fontSize: "3rem", color: "var(--gray-400)" }}
                  >
                    📦
                  </div>
                  <p style={{ color: "var(--gray-600)" }}>
                    No active packages available right now.
                  </p>
                </div>
              )}
              <div className="d-flex flex-wrap gap-4">
                {packages
                  .map((pkg) => {
                    console.log("Package details:", pkg); // Debug log
                    // Ensure we have a valid string ID
                    const packageId =
                      typeof pkg.id === "object"
                        ? binaryToUuid(pkg.id)
                        : pkg.id;
                    if (!packageId) {
                      console.error("Invalid package ID:", pkg.id);
                      return null;
                    }

                    return (
                      <div
                        key={packageId}
                        className="card flex-1"
                        style={{
                          minWidth: "280px",
                          border: "2px solid var(--primary-200)",
                          transition: "all var(--transition-base)",
                        }}
                      >
                        <div
                          className="card-header text-center"
                          style={{
                            background:
                              "linear-gradient(135deg, var(--primary-50), var(--secondary-50))",
                          }}
                        >
                          <h4
                            className="card-title"
                            style={{ color: "var(--primary-700)" }}
                          >
                            {pkg.name}
                          </h4>
                        </div>
                        <div className="card-body text-center">
                          <p
                            style={{
                              color: "var(--gray-600)",
                              marginBottom: "var(--space-4)",
                            }}
                          >
                            {pkg.description}
                          </p>
                          <div className="mb-4">
                            <div className="mb-2">
                              <span
                                style={{
                                  fontSize: "var(--font-size-sm)",
                                  color: "var(--gray-500)",
                                  textTransform: "uppercase",
                                  letterSpacing: "0.05em",
                                }}
                              >
                                Duration
                              </span>
                            </div>
                            <div
                              style={{
                                fontSize: "var(--font-size-xl)",
                                fontWeight: "bold",
                                color: "var(--success-600)",
                              }}
                            >
                              {formatTime(pkg.time_seconds)}
                            </div>
                          </div>
                          <div className="mb-4">
                            <div className="mb-2">
                              <span
                                style={{
                                  fontSize: "var(--font-size-sm)",
                                  color: "var(--gray-500)",
                                  textTransform: "uppercase",
                                  letterSpacing: "0.05em",
                                }}
                              >
                                Price
                              </span>
                            </div>
                            <div
                              style={{
                                fontSize: "var(--font-size-2xl)",
                                fontWeight: "bold",
                                color: "var(--primary-600)",
                              }}
                            >
                              ¢ {parseFloat(pkg.price).toFixed(2)}
                            </div>
                          </div>
                          <button
                            className="btn btn-primary w-100"
                            onClick={() =>
                              handlePurchaseConfirmation(
                                packageId,
                                parseFloat(pkg.price),
                                pkg.name,
                                pkg.time_seconds
                              )
                            }
                            disabled={purchaseLoading}
                          >
                            {purchaseLoading ? (
                              <>
                                <div className="spinner"></div>
                                Processing...
                              </>
                            ) : (
                              <>
                                <i className="fas fa-shopping-cart"></i>
                                Buy Now
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })
                  .filter(Boolean)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CustomerPortal;

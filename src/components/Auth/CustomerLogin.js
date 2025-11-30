// /client/src/components/Auth/CustomerLogin.js

import React, { useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import axiosInstance from "../../api/axiosInstance";

function CustomerLogin() {
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const navigate = useNavigate();
  const location = useLocation();

  // Check for registration success message or pre-filled phone number
  React.useEffect(() => {
    if (location.state?.message) {
      setSuccess(location.state.message);
    }
    if (location.state?.phoneNumber) {
      setPhoneNumber(location.state.phoneNumber);
    }
  }, [location.state]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    try {
      // Endpoint: POST /api/auth/customer/login
      const response = await axiosInstance.post("/auth/customer/login", {
        phoneNumber,
        password,
      });

      // Success: Store token and user data
      localStorage.setItem("token", response.data.token);

      // Decode the JWT token to get customer ID
      const token = response.data.token;
      const base64Url = token.split(".")[1];
      const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split("")
          .map(function (c) {
            return "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2);
          })
          .join("")
      );
      const tokenData = JSON.parse(jsonPayload);

      localStorage.setItem(
        "user",
        JSON.stringify({
          role: "customer",
          phoneNumber: phoneNumber,
          customerId: tokenData.id, // Extract customer ID from JWT token
          deviceId: response.data.deviceId, // Store device ID for purchase tracking
        })
      );

      // Redirect to the customer portal
      navigate("/portal/status");
    } catch (err) {
      // This is where "Access time exhausted" or "Invalid login" errors appear
      setError(err.response?.data?.message || "Login failed. Check server.");
      console.error(err);
    }
  };

  return (
    <div
      className="d-flex justify-content-center align-items-center"
      style={{
        minHeight: "100vh",
        background:
          "linear-gradient(135deg, var(--success-500), var(--primary-600))",
      }}
    >
      <div
        className="card"
        style={{ width: "100%", maxWidth: "400px", margin: "var(--space-6)" }}
      >
        <div
          className="card-header text-center"
          style={{
            background:
              "linear-gradient(135deg, var(--success-50), var(--primary-50))",
          }}
        >
          <div className="mb-3" style={{ fontSize: "3rem" }}>
            🌐
          </div>
          <h2 className="card-title mb-2">Internet Access</h2>
          <p className="mb-0" style={{ color: "var(--gray-600)" }}>
            Log in to access the internet and manage your account
          </p>
        </div>
        <div className="card-body">
          {success && <div className="alert alert-success mb-4">{success}</div>}
          {error && <div className="alert alert-danger mb-4">{error}</div>}
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="phoneNumber">
                <i className="fas fa-phone"></i> Phone Number
              </label>
              <input
                type="tel"
                id="phoneNumber"
                className="form-control"
                placeholder="+233XXXXXXXXX"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="password">
                <i className="fas fa-lock"></i> Password
              </label>
              <input
                type="password"
                id="password"
                className="form-control"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-success w-100 btn-lg">
              <i className="fas fa-wifi"></i> Connect to Internet
            </button>
          </form>
        </div>
        <div
          className="card-footer text-center"
          style={{ background: "var(--gray-50)" }}
        >
          <p className="mb-0" style={{ color: "var(--gray-600)" }}>
            Don't have an account?{" "}
            <Link to="/customer/signup" className="btn btn-primary btn-sm">
              Sign up here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default CustomerLogin;

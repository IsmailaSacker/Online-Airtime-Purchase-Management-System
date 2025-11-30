import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import axiosInstance from "../../api/axiosInstance";

const AdminLogin = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    try {
      const response = await axiosInstance.post("/auth/user/login", {
        email,
        password,
      });

      // Success: Store token and user data
      localStorage.setItem("token", response.data.token);
      localStorage.setItem(
        "user",
        JSON.stringify({
          id: response.data.id,
          email: response.data.email,
          fullname: response.data.fullname,
          role: response.data.role,
          isAdmin: response.data.isAdmin,
          isManager: response.data.isManager,
          isAgent: response.data.isAgent,
        })
      );

      // Redirect to the main dashboard
      navigate("/admin/dashboard");
    } catch (err) {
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
          "linear-gradient(135deg, var(--primary-600), var(--secondary-600))",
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
              "linear-gradient(135deg, var(--primary-50), var(--secondary-50))",
          }}
        >
          <div className="mb-3" style={{ fontSize: "3rem" }}>
            🛡️
          </div>
          <h2 className="card-title mb-2">Staff/Admin Portal</h2>
          <p className="mb-0" style={{ color: "var(--gray-600)" }}>
            Sign in to access the management system
          </p>
        </div>
        <div className="card-body">
          {error && <div className="alert alert-danger mb-4">{error}</div>}
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">
                <i className="fas fa-envelope"></i> Email Address
              </label>
              <input
                type="email"
                className="form-control"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">
                <i className="fas fa-lock"></i> Password
              </label>
              <input
                type="password"
                className="form-control"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary w-100 btn-lg">
              <i className="fas fa-sign-in-alt"></i> Sign In
            </button>
          </form>
        </div>
        <div
          className="card-footer text-center"
          style={{ background: "var(--gray-50)" }}
        >
          <small style={{ color: "var(--gray-500)" }}>
            Need help? Contact your system administrator
          </small>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;

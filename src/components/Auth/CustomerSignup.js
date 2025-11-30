// /client/src/components/Auth/CustomerSignup.js

import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import axiosInstance from "../../api/axiosInstance";

function CustomerSignup() {
  const [formData, setFormData] = useState({
    phoneNumber: "",
    password: "",
    confirmPassword: "",
    macAddress: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const navigate = useNavigate();

  // Auto-detect MAC address (simulation)
  const detectMacAddress = () => {
    // In a real application, this would detect the actual MAC address
    // For now, we'll generate a simulated one
    const mac = Array.from({ length: 6 }, () =>
      Math.floor(Math.random() * 256)
        .toString(16)
        .padStart(2, "0")
    )
      .join(":")
      .toUpperCase();

    setFormData((prev) => ({ ...prev, macAddress: mac }));
  };

  React.useEffect(() => {
    // Auto-detect MAC address when component mounts
    detectMacAddress();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const validateForm = () => {
    if (!formData.phoneNumber.trim()) {
      setError("Phone number is required");
      return false;
    }

    if (!/^\+233\d{9}$/.test(formData.phoneNumber)) {
      setError("Phone number must be in format +233XXXXXXXXX");
      return false;
    }

    if (!formData.password.trim()) {
      setError("Password is required");
      return false;
    }

    if (formData.password.length < 6) {
      setError("Password must be at least 6 characters long");
      return false;
    }

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match");
      return false;
    }

    // Ensure MAC address is auto-detected
    if (!formData.macAddress.trim()) {
      setError(
        "Device information is being detected. Please wait a moment and try again."
      );
      return false;
    }

    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Ensure MAC address is detected before validation
    if (!formData.macAddress.trim()) {
      detectMacAddress();
      // Give a brief moment for the state to update
      setTimeout(() => {
        if (!formData.macAddress.trim()) {
          setError(
            "Unable to detect device information. Please refresh and try again."
          );
          return;
        }
      }, 100);
    }

    if (!validateForm()) {
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      // Register the customer
      const response = await axiosInstance.post("/auth/customer/register", {
        phoneNumber: formData.phoneNumber,
        password: formData.password,
        macAddress: formData.macAddress,
      });

      if (response.status === 201) {
        setSuccess(
          "Account created successfully! You can now log in and start browsing."
        );

        // Auto-login after successful registration
        setTimeout(() => {
          navigate("/customer/login", {
            state: {
              phoneNumber: formData.phoneNumber,
              message: "Registration successful! Please log in to continue.",
            },
          });
        }, 2000);
      }
    } catch (err) {
      console.error("Registration error:", err);

      if (err.response?.status === 409) {
        setError(
          "An account with this phone number already exists. Please log in instead."
        );
      } else if (err.response?.status === 400) {
        setError(
          err.response.data.message ||
            "Invalid registration details. Please check your information."
        );
      } else {
        setError("Registration failed. Please try again later.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="d-flex justify-content-center align-items-center"
      style={{
        minHeight: "100vh",
        background:
          "linear-gradient(135deg, var(--secondary-500), var(--success-600))",
      }}
    >
      <div
        className="card"
        style={{ width: "100%", maxWidth: "450px", margin: "var(--space-6)" }}
      >
        <div
          className="card-header text-center"
          style={{
            background:
              "linear-gradient(135deg, var(--secondary-50), var(--success-50))",
          }}
        >
          <div className="mb-3" style={{ fontSize: "3rem" }}>
            🚀
          </div>
          <h2 className="card-title mb-2">Create Your Account</h2>
          <p className="mb-2" style={{ color: "var(--gray-600)" }}>
            Sign up to start browsing with our internet packages
          </p>
          {formData.macAddress && (
            <div
              className="alert alert-success"
              style={{ padding: "var(--space-2)", marginBottom: 0 }}
            >
              <i className="fas fa-check-circle"></i> Device automatically
              detected
            </div>
          )}
        </div>
        <div className="card-body">
          {error && <div className="alert alert-danger mb-4">{error}</div>}
          {success && <div className="alert alert-success mb-4">{success}</div>}
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="phoneNumber">
                <i className="fas fa-phone"></i> Phone Number
              </label>
              <input
                type="tel"
                id="phoneNumber"
                name="phoneNumber"
                className="form-control"
                value={formData.phoneNumber}
                onChange={handleChange}
                placeholder="+233XXXXXXXXX"
                disabled={loading}
                required
              />
              <small
                style={{
                  color: "var(--gray-500)",
                  fontSize: "var(--font-size-xs)",
                }}
              >
                Enter your phone number in format: +233XXXXXXXXX
              </small>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="password">
                <i className="fas fa-lock"></i> Password
              </label>
              <input
                type="password"
                id="password"
                name="password"
                className="form-control"
                value={formData.password}
                onChange={handleChange}
                placeholder="Enter your password"
                disabled={loading}
                required
              />
              <small
                style={{
                  color: "var(--gray-500)",
                  fontSize: "var(--font-size-xs)",
                }}
              >
                Password must be at least 6 characters long
              </small>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="confirmPassword">
                <i className="fas fa-lock"></i> Confirm Password
              </label>
              <input
                type="password"
                id="confirmPassword"
                name="confirmPassword"
                className="form-control"
                value={formData.confirmPassword}
                onChange={handleChange}
                placeholder="Confirm your password"
                disabled={loading}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-success w-100 btn-lg"
              disabled={loading}
            >
              {loading ? (
                <>
                  <div className="spinner"></div>
                  Creating Account...
                </>
              ) : (
                <>
                  <i className="fas fa-user-plus"></i>
                  Create Account
                </>
              )}
            </button>
          </form>
        </div>
        <div
          className="card-footer text-center"
          style={{ background: "var(--gray-50)" }}
        >
          <p className="mb-0" style={{ color: "var(--gray-600)" }}>
            Already have an account?{" "}
            <Link to="/customer/login" className="btn btn-primary btn-sm">
              Log in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default CustomerSignup;

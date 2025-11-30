// /client/src/components/Admin/UserFormModal.js

import React, { useState, useEffect } from "react";
import axiosInstance from "../../api/axiosInstance";
import { FaTimes } from "react-icons/fa";
import { toast } from "react-toastify";
// Assume you're using a CSS file for modal styling

const UserFormModal = ({ userToEdit, onClose, onUserSaved }) => {
  // Initialize form state with empty defaults
  const [formData, setFormData] = useState({
    fullname: "",
    email: "",
    password: "",
    isManager: false,
    isAdmin: false,
    isAgent: false,
  });

  // Update form data when userToEdit changes
  useEffect(() => {
    if (userToEdit) {
      setFormData({
        fullname: userToEdit.fullname || "",
        email: userToEdit.email || "",
        password: "", // Never pre-fill passwords
        isManager: Boolean(userToEdit.is_manager), // Ensure boolean value
        isAdmin: Boolean(userToEdit.is_admin), // Ensure boolean value
        isAgent: Boolean(userToEdit.is_agent), // Ensure boolean value, defaults to false if undefined
      });
    }
  }, [userToEdit]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    if (
      type === "checkbox" &&
      (name === "isAgent" || name === "isManager" || name === "isAdmin")
    ) {
      // If checking a role, uncheck other roles
      if (checked) {
        setFormData((prev) => ({
          ...prev,
          isAgent: name === "isAgent",
          isManager: name === "isManager",
          isAdmin: name === "isAdmin",
        }));
      } else {
        // If unchecking, just uncheck that specific role
        setFormData((prev) => ({
          ...prev,
          [name]: false,
        }));
      }
    } else {
      setFormData((prev) => ({
        ...prev,
        [name]: type === "checkbox" ? checked : value,
      }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    // Add validation before submitting
    if (!formData.email) {
      const msg = "Email is required";
      setError(msg);
      toast.error(msg);
      setLoading(false);
      return;
    }

    if (!userToEdit && !formData.password) {
      const msg = "Password is required for new accounts";
      setError(msg);
      toast.error(msg);
      setLoading(false);
      return;
    }

    // Prepare data for submission
    const submitData = {
      fullname: formData.fullname.trim(),
      email: formData.email,
      is_agent: formData.isAgent ? 1 : 0, // Convert to 1/0 for MySQL
      is_manager: formData.isManager ? 1 : 0, // Convert to 1/0 for MySQL
      is_admin: formData.isAdmin ? 1 : 0, // Convert to 1/0 for MySQL
      ...(formData.password && { password: formData.password }), // Only include password if it's not empty
    };

    console.log("Submitting user data:", {
      type: userToEdit ? "update" : "create",
      userId: userToEdit?.id,
      submitData: {
        ...submitData,
        password: submitData.password ? "***" : undefined, // Hide password in logs
      },
    });

    const endpoint = userToEdit
      ? `/admin/users/${userToEdit.id}` // Update user endpoint
      : "/admin/users/create"; // Create user endpoint
    const method = userToEdit ? "put" : "post";

    try {
      await axiosInstance[method](endpoint, submitData);

      // Show success message
      toast.success(
        userToEdit
          ? "Staff account updated successfully"
          : "New staff account created successfully"
      );

      // Notify parent component to refresh list
      onUserSaved();
      onClose(); // Close the modal
    } catch (err) {
      console.error("Error saving user:", err.response?.data || err);
      const errorMessage =
        err.response?.data?.message || "Failed to save staff account.";
      toast.error(errorMessage);
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <header className="modal-header">
          <h3>
            {userToEdit ? "Edit Staff Account" : "Create New Staff Account"}
          </h3>
          <button className="close-btn" onClick={onClose} disabled={loading}>
            <FaTimes />
          </button>
        </header>

        <form onSubmit={handleSubmit}>
          {error && <p className="alert alert-danger">{error}</p>}

          <div className="form-group">
            <label htmlFor="fullname">Full Name</label>
            <input
              type="text"
              id="fullname"
              name="fullname"
              value={formData.fullname}
              onChange={handleChange}
              disabled={loading}
              required
              placeholder="Enter full name"
            />
          </div>

          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input
              type="email"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              disabled={userToEdit ? true : loading} // Prevent editing email if updating
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">
              Password{" "}
              {userToEdit && (
                <small>(Leave blank to keep current password)</small>
              )}
            </label>
            <input
              type="password"
              id="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              disabled={loading}
              required={!userToEdit} // Required only for creation
            />
          </div>

          <div className="form-group">
            <label>User Role (Select only one)</label>
            <small style={{ color: "#666", fontSize: "0.8rem" }}>
              Users can have only one primary role. Selecting a new role will
              automatically deselect others.
            </small>
          </div>

          <div className="form-group-check">
            <input
              type="checkbox"
              id="isAgent"
              name="isAgent"
              checked={formData.isAgent}
              onChange={handleChange}
              disabled={loading}
            />
            <label htmlFor="isAgent">Is Agent (Frontline Support)</label>
          </div>

          <div className="form-group-check">
            <input
              type="checkbox"
              id="isManager"
              name="isManager"
              checked={formData.isManager}
              onChange={handleChange}
              disabled={loading}
            />
            <label htmlFor="isManager">Is Manager</label>
          </div>

          <div className="form-group-check">
            <input
              type="checkbox"
              id="isAdmin"
              name="isAdmin"
              checked={formData.isAdmin}
              onChange={handleChange}
              disabled={loading}
            />
            <label htmlFor="isAdmin">Is Administrator</label>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={loading}
            >
              Cancel
            </button>{" "}
            <button
              type="submit"
              className={`btn ${loading ? "btn-secondary" : "btn-success"}`}
              disabled={loading}
            >
              {loading ? (
                <span>
                  <i className="fas fa-spinner fa-spin"></i> Saving...
                </span>
              ) : userToEdit ? (
                "Update Account"
              ) : (
                "Create Account"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default UserFormModal;

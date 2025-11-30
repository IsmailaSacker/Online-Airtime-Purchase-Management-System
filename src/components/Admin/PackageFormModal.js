import React, { useState, useEffect } from "react";
import axiosInstance from "../../api/axiosInstance";
import { FaTimes } from "react-icons/fa";
import { toast } from "react-toastify";

const PackageFormModal = ({ show, editingPackage, onClose, onSuccess }) => {
  // Initialize form state
  const [formData, setFormData] = useState({
    name: "",
    price: "0.00",
    time_hours: "1", // Default 1 hour
    description: "",
    is_active: true, // Default new packages to active
  });

  // Update form data when editingPackage changes
  useEffect(() => {
    if (editingPackage) {
      // For editing, convert seconds to hours for display
      const seconds =
        editingPackage.time_seconds || editingPackage.time_minutes * 60;
      const hours = seconds / 3600; // Convert seconds to hours
      setFormData({
        name: editingPackage.name,
        price: editingPackage.price.toString(), // Convert number to string for input value
        time_hours: hours.toString(),
        description: editingPackage.description || "",
        is_active: editingPackage.is_active,
      });
    } else {
      // Reset to default values for new package
      setFormData({
        name: "",
        price: "0.00",
        time_hours: "1", // Default 1 hour
        description: "",
        is_active: true, // Default new packages to active
      });
    }
  }, [editingPackage]);

  // Reset form when modal closes
  useEffect(() => {
    if (!show) {
      // Small delay to avoid flashing of reset form before modal closes
      const timer = setTimeout(() => {
        setFormData({
          name: "",
          price: "0.00",
          time_hours: "1",
          description: "",
          is_active: true,
        });
        setError(null);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [show]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    // Client-side validation for numerical fields
    const price = parseFloat(formData.price);
    const time_hours = parseFloat(formData.time_hours);

    if (isNaN(price) || price < 0) {
      const msg = "Price must be a valid positive number.";
      setError(msg);
      toast.error(msg);
      setLoading(false);
      return;
    }
    if (isNaN(time_hours) || time_hours <= 0) {
      const msg = "Time duration must be a positive number of hours.";
      setError(msg);
      toast.error(msg);
      setLoading(false);
      return;
    }

    // Convert hours to seconds for backend
    const time_seconds = Math.round(time_hours * 3600);

    console.log("Form data before submission:", formData);

    const payload = {
      name: formData.name.trim(),
      description: formData.description.trim(),
      price: price,
      time_seconds: time_seconds,
      is_active: formData.is_active,
    };
    console.log("Sending payload:", payload);

    const endpoint = editingPackage
      ? `/admin/packages/${editingPackage.id}`
      : "/admin/packages";
    const method = editingPackage ? "put" : "post";

    try {
      const response = await axiosInstance[method](endpoint, payload);
      console.log("Server response:", response.data);

      // Notify parent component with success action and package name
      onSuccess(editingPackage ? "update" : "create", payload.name);
      onClose(); // Close the modal
    } catch (err) {
      console.error("Error saving package:", err.response?.data || err);
      const errorMessage =
        err.response?.data?.message ||
        err.response?.data?.error ||
        `Failed to ${editingPackage ? "update" : "create"} package.`;
      setError(errorMessage);
      // Show error toast
      toast.error(errorMessage, {
        position: "top-right",
        autoClose: 5000,
      });
    } finally {
      setLoading(false);
    }
  };

  if (!show) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal-content">
        <div className="modal-header">
          <h3>
            {editingPackage
              ? "Edit Service Package"
              : "Create New Service Package"}
          </h3>
          <button className="close-btn" onClick={onClose} disabled={loading}>
            <FaTimes />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && (
              <div
                style={{
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  color: "#dc2626",
                  padding: "0.75rem",
                  borderRadius: "8px",
                  marginBottom: "1rem",
                }}
              >
                {error}
              </div>
            )}

            <div className="form-group">
              <label htmlFor="name">Package Name</label>
              <input
                type="text"
                id="name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                disabled={loading}
                required
                placeholder="Enter package name"
              />
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "1rem",
              }}
            >
              <div className="form-group">
                <label htmlFor="price">Price (¢)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  id="price"
                  name="price"
                  value={formData.price}
                  onChange={handleChange}
                  disabled={loading}
                  required
                  placeholder="0.00"
                />
              </div>

              <div className="form-group">
                <label htmlFor="time_hours">Time Duration (hours)</label>
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  id="time_hours"
                  name="time_hours"
                  value={formData.time_hours}
                  onChange={handleChange}
                  disabled={loading}
                  required
                  placeholder="1"
                />
                <small style={{ color: "#64748b", fontSize: "0.75rem" }}>
                  Enter duration in hours (e.g., 1 for 1 hour, 0.5 for 30
                  minutes)
                </small>

                {/* Quick Hour Presets */}
                <div style={{ marginTop: "0.75rem" }}>
                  <div
                    style={{
                      marginBottom: "0.5rem",
                      fontSize: "0.8rem",
                      color: "#374151",
                      fontWeight: "500",
                    }}
                  >
                    Quick Select:
                  </div>
                  <div
                    style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}
                  >
                    {[0.5, 1, 2, 3, 4, 6, 8, 12, 24].map((hours) => (
                      <button
                        key={hours}
                        type="button"
                        onClick={() =>
                          setFormData({
                            ...formData,
                            time_hours: hours.toString(),
                          })
                        }
                        disabled={loading}
                        style={{
                          padding: "0.25rem 0.5rem",
                          border: "1px solid #d1d5db",
                          borderRadius: "4px",
                          background:
                            formData.time_hours === hours.toString()
                              ? "#3b82f6"
                              : "white",
                          color:
                            formData.time_hours === hours.toString()
                              ? "white"
                              : "#374151",
                          fontSize: "0.75rem",
                          cursor: loading ? "not-allowed" : "pointer",
                          transition: "all 0.2s ease",
                        }}
                        onMouseOver={(e) => {
                          if (
                            !loading &&
                            formData.time_hours !== hours.toString()
                          ) {
                            e.target.style.background = "#f3f4f6";
                          }
                        }}
                        onMouseOut={(e) => {
                          if (
                            !loading &&
                            formData.time_hours !== hours.toString()
                          ) {
                            e.target.style.background = "white";
                          }
                        }}
                      >
                        {hours === 0.5 ? "30min" : `${hours}h`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="description">Description</label>
              <textarea
                id="description"
                name="description"
                rows="3"
                value={formData.description}
                onChange={handleChange}
                disabled={loading}
                placeholder="Optional package description"
              ></textarea>
            </div>

            <div className="form-group">
              <div
                style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
              >
                <input
                  type="checkbox"
                  id="is_active"
                  name="is_active"
                  checked={formData.is_active}
                  onChange={handleChange}
                  disabled={loading}
                />
                <label
                  htmlFor="is_active"
                  style={{ margin: 0, cursor: "pointer", fontSize: "0.875rem" }}
                >
                  Active Package (Visible to Customers)
                </label>
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button type="submit" disabled={loading}>
              {loading
                ? "Saving..."
                : editingPackage
                ? "Update Package"
                : "Create Package"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PackageFormModal;

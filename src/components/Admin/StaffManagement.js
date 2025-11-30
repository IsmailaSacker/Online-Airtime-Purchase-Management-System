// /client/src/components/Admin/StaffManagement.js

import React, { useState, useEffect } from "react";
import axiosInstance from "../../api/axiosInstance";
import { FaUserPlus, FaTrash, FaEdit } from "react-icons/fa";
import UserFormModal from "./UserFormModal";
import { toast } from "react-toastify";
//import "../../styles/Admin/StaffManagement.css"; // Assuming you create a CSS file

const StaffManagement = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);

  // State for the new user form (You'll expand this later)
  //   const [newUserForm, setNewUserForm] = useState({
  //     email: "",
  //     password: "",
  //     isManager: false,
  //     isAdmin: false,
  //   });

  const fetchUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      // CRITICAL: Hits the endpoint we set up in adminController.js
      const response = await axiosInstance.get("/admin/users");
      setUsers(response.data);
      console.log("Fetched Admin Users:", response.data); // Debugging line
    } catch (err) {
      console.error("Error fetching users:", err);
      setError("Failed to load staff accounts.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  // Placeholder functions (to be completed later)
  //   const handleCreateUser = () => {
  //     // Logic for creating a new user (via a modal)
  //     console.log("Creating user:", newUserForm);
  //     setShowModal(false);
  //   };

  // We will update handleDeleteUser with the actual backend call (from last response)
  const handleDeleteUser = async (userId) => {
    if (
      window.confirm(
        "Are you sure you want to delete this staff account? This action cannot be undone."
      )
    ) {
      try {
        await axiosInstance.delete(`/admin/users/${userId}`);
        toast.success("Staff account deleted successfully");
        fetchUsers(); // Refresh the list after successful deletion
      } catch (err) {
        console.error("Error deleting user:", err.response?.data || err);
        const errorMessage =
          err.response?.data?.message || "Failed to delete staff account.";
        toast.error(errorMessage);
        setError(errorMessage);
      }
    }
  };

  const handleOpenCreateModal = () => {
    setEditingUser(null);
    setShowModal(true);
  };

  const handleOpenEditModal = (user) => {
    setEditingUser(user);
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setEditingUser(null);
    setShowModal(false);
  };

  // --- Render Logic ---

  if (loading) return <p>Loading staff accounts...</p>;
  if (error) return <p className="error-message">Error: {error}</p>;

  return (
    <div className="staff-management">
      <h2>👤 Staff Account Management</h2>
      <p>Manage all Administrator and Manager accounts.</p>
      <hr />

      <button className="btn btn-primary mb-3" onClick={handleOpenCreateModal}>
        <FaUserPlus className="me-2" /> Add New Staff
      </button>

      <div className="table-responsive">
        <table className="table table-striped">
          <thead>
            <tr>
              <th>Full Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Account ID</th>
              <th>Created At</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan="6" className="text-center">
                  No staff accounts found.
                </td>
              </tr>
            ) : (
              users.map((user) => (
                <tr key={user.id}>
                  <td>{user.fullname}</td>
                  <td>{user.email}</td>
                  <td>
                    {user.is_admin
                      ? "Admin"
                      : user.is_manager
                      ? "Manager"
                      : user.is_agent
                      ? "Agent"
                      : "Staff"}
                  </td>
                  <td>{user.id.substring(0, 8)}...</td>
                  {/* Truncate UUID */}
                  <td>{new Date(user.created_at).toLocaleDateString()}</td>
                  <td>
                    <button
                      className="btn btn-sm btn-info me-2"
                      onClick={() => handleOpenEditModal(user)}
                    >
                      <FaEdit />
                    </button>
                    {"  "}
                    <button
                      className="btn btn-sm btn-danger"
                      onClick={() => handleDeleteUser(user.id)}
                    >
                      <FaTrash />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Placeholder for Add/Edit User Modal (To be implemented) */}
      {(showModal || editingUser) && (
        <UserFormModal
          // userToEdit will be null for creation, or the user object for editing
          userToEdit={editingUser}
          // Closes the modal and resets the editing state
          onClose={handleCloseModal}
          // Fetches the updated list of users after a successful save/create
          onUserSaved={fetchUsers}
        />
      )}
    </div>
  );
};

export default StaffManagement;

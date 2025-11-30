import React, { useState, useEffect } from "react";
import axiosInstance from "../../api/axiosInstance";
import { FaPlus, FaTrash, FaEdit } from "react-icons/fa";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import PackageFormModal from "./PackageFormModal";

const PackageConfiguration = () => {
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingPackage, setEditingPackage] = useState(null); // Null for creation, package object for edit

  // Function to format price safely
  const formatPrice = (price) => {
    try {
      const numPrice = typeof price === "number" ? price : parseFloat(price);
      return numPrice.toFixed(2);
    } catch (err) {
      console.error("Error formatting price:", price, err);
      return "0.00";
    }
  };

  // Function to fetch all service packages from the backend
  const fetchPackages = async () => {
    setLoading(true);
    setError(null);
    try {
      // CRITICAL: Hits the endpoint we set up in adminRoutes.js
      const response = await axiosInstance.get("/admin/packages");
      // Ensure prices are numbers
      const packagesWithFormattedData = response.data.map((pkg) => ({
        ...pkg,
        price:
          typeof pkg.price === "number"
            ? pkg.price
            : parseFloat(pkg.price) || 0,
      }));
      setPackages(packagesWithFormattedData);
      console.log("Fetched Service Packages:", packagesWithFormattedData);
    } catch (err) {
      console.error("Error fetching packages:", err.response?.data || err);
      setError("Failed to load service packages.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPackages();
  }, []);

  // Handlers for CRUD actions
  const handleOpenCreateModal = () => {
    setEditingPackage(null);
    setShowModal(true);
  };

  const handleOpenEditModal = (pkg) => {
    // Convert the time to seconds if it's in minutes
    const packageToEdit = {
      ...pkg,
      time_seconds: pkg.time_seconds || pkg.time_minutes * 60, // Handle both formats
    };
    setEditingPackage(packageToEdit);
    setShowModal(true);
  };

  const handleDeletePackage = async (packageId) => {
    if (
      !window.confirm(
        "Are you sure you want to delete this package? This cannot be undone."
      )
    ) {
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // First validate that we have a proper UUID
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          packageId
        )
      ) {
        throw new Error("Invalid package ID format");
      }

      // Send delete request
      await axiosInstance.delete(`/admin/packages/${packageId}`);

      // Refresh the list after successful deletion
      await fetchPackages();

      // Show success message
      toast.success("Package deleted successfully!", {
        position: "top-right",
        autoClose: 3000,
        hideProgressBar: false,
        closeOnClick: true,
        pauseOnHover: true,
        draggable: true,
      });
    } catch (err) {
      console.error("Error deleting package:", err);
      const errorMsg =
        err.response?.data?.message ||
        err.message ||
        "Failed to delete package.";
      setError(errorMsg);
      toast.error(errorMsg, {
        position: "top-right",
        autoClose: 5000,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCloseModal = () => {
    setEditingPackage(null);
    setShowModal(false);
  };

  // --- Render Logic ---

  if (loading) return <div className="p-4">Loading packages...</div>;
  if (error)
    return (
      <div className="p-4 text-red-600 bg-red-100 border border-red-200 rounded">
        Error: {error}
      </div>
    );

  // Handler for successful operations
  const handleSuccess = async (action, packageName) => {
    const messages = {
      create: `Package "${packageName}" created successfully!`,
      update: `Package "${packageName}" updated successfully!`,
      delete: `Package deleted successfully!`,
    };

    toast.success(messages[action], {
      position: "top-right",
      autoClose: 3000,
      hideProgressBar: false,
      closeOnClick: true,
      pauseOnHover: true,
      draggable: true,
    });

    // Refresh the package list
    await fetchPackages();

    // Close the modal after successful operation
    if (action !== "delete") {
      handleCloseModal();
    }
  };

  return (
    <div className="package-config p-6 bg-white rounded-lg shadow-xl">
      <h2 className="text-3xl font-semibold text-gray-800 mb-2">
        💰 Service Package Configuration
      </h2>
      <p className="text-gray-600 mb-4">
        Define and manage the pricing and time packages available to customers.
      </p>
      <hr className="mb-6" />

      <button
        className="btn btn-success mb-6 flex items-center px-4 py-2"
        onClick={handleOpenCreateModal}
      >
        <FaPlus className="mr-2" /> Create New Package
      </button>

      <div className="table-responsive">
        <table className="min-w-full table-auto border-collapse">
          <thead>
            <tr className="bg-gray-100 text-gray-600 uppercase text-sm leading-normal">
              <th className="py-3 px-6 text-left">Name</th>
              <th className="py-3 px-6 text-left">Price (¢)</th>
              <th className="py-3 px-6 text-center">Time (Seconds/Mins)</th>
              <th className="py-3 px-6 text-center">Active</th>
              <th className="py-3 px-6 text-center">Description</th>
              <th className="py-3 px-6 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="text-gray-700 text-sm font-light">
            {packages.length === 0 ? (
              <tr>
                <td
                  colSpan="6"
                  className="py-3 text-center italic text-gray-500"
                >
                  No service packages defined.
                </td>
              </tr>
            ) : (
              packages.map((pkg) => (
                <tr
                  key={pkg.id}
                  className="border-b border-gray-200 hover:bg-gray-50"
                >
                  <td className="py-3 px-6 text-left whitespace-nowrap font-medium">
                    {pkg.name}
                  </td>
                  <td className="py-3 px-6 text-left">
                    ¢ {formatPrice(pkg.price)}
                  </td>
                  <td className="py-3 px-6 text-center">
                    {pkg.time_seconds
                      ? `${pkg.time_seconds} (${Math.floor(
                          pkg.time_seconds / 60
                        )} mins)`
                      : `${pkg.time_minutes * 60} (${pkg.time_minutes} mins)`}
                  </td>
                  <td className="py-3 px-6 text-center">
                    <span
                      className={`px-2 py-1 text-xs font-semibold rounded ${
                        pkg.is_active
                          ? "bg-green-200 text-green-800"
                          : "bg-red-200 text-red-800"
                      }`}
                    >
                      {pkg.is_active ? "Yes" : "No"}
                    </span>
                  </td>
                  <td
                    className="py-3 px-6 text-center max-w-xs overflow-hidden truncate"
                    title={pkg.description}
                  >
                    {pkg.description || "N/A"}
                  </td>
                  <td className="py-3 px-6 text-center">
                    <div className="flex item-center justify-center">
                      <button
                        className={`w-6 mr-3 transform hover:scale-110 ${
                          loading
                            ? "opacity-50 cursor-not-allowed"
                            : "text-blue-500"
                        }`}
                        onClick={() => handleOpenEditModal(pkg)}
                        title="Edit Package"
                        disabled={loading}
                      >
                        <FaEdit />
                      </button>{" "}
                      <button
                        className={`w-6 transform hover:scale-110 ${
                          loading
                            ? "opacity-50 cursor-not-allowed"
                            : "text-red-500"
                        }`}
                        onClick={() => handleDeletePackage(pkg.id)}
                        title="Delete Package"
                        disabled={loading}
                      >
                        <FaTrash color={loading ? "#999" : "red"} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <PackageFormModal
        show={showModal}
        onClose={handleCloseModal}
        onSuccess={handleSuccess}
        editingPackage={editingPackage}
      />
    </div>
  );
};

export default PackageConfiguration;

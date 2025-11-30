import React from "react";
import { Navigate, Outlet } from "react-router-dom";

const PrivateRoute = ({ allowedRoles = [] }) => {
  const token = localStorage.getItem("token");
  const userString = localStorage.getItem("user");

  if (!token || !userString) {
    // Not logged in, redirect to login page
    return <Navigate to="/admin/login" replace />;
  }

  try {
    const user = JSON.parse(userString);

    // Check if the user's role is included in the allowedRoles list
    if (allowedRoles.includes(user.role)) {
      return <Outlet />;
    } else {
      // Logged in but unauthorized role
      return <Navigate to="/unauthorized" replace />;
    }
  } catch (e) {
    // Invalid user data, clear and redirect
    localStorage.clear();
    return <Navigate to="/admin/login" replace />;
  }
};

export default PrivateRoute;

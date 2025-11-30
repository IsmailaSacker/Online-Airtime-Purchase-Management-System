// import logo from './logo.svg';
import "./App.css";

// function App() {
//   return (
//     <div className="App">
//       <header className="App-header">
//         <img src={logo} className="App-logo" alt="logo" />
//         <p>
//           Edit <code>src/App.js</code> and save to reload.
//         </p>
//         <a
//           className="App-link"
//           href="https://reactjs.org"
//           target="_blank"
//           rel="noopener noreferrer"
//         >
//           Learn React
//         </a>
//       </header>
//     </div>
//   );
// }

// export default App;

import React from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "./styles/modern-theme.css";
import AdminLogin from "./components/Auth/AdminLogin";
import AdminDashboard from "./pages/AdminDashboard";
import PrivateRoute from "./components/Layout/PrivateRoute";
import CustomerLogin from "./components/Auth/CustomerLogin";
import CustomerSignup from "./components/Auth/CustomerSignup";
import CustomerPortal from "./pages/CustomerPortal";

function App() {
  return (
    <Router>
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="light"
      />
      <Routes>
        {/* --- Public Routes --- */}
        <Route path="/admin/login" element={<AdminLogin />} />

        <Route path="/customer/login" element={<CustomerLogin />} />
        <Route path="/customer/signup" element={<CustomerSignup />} />

        {/* --- Protected Customer Routes --- */}
        <Route element={<PrivateRoute allowedRoles={["customer"]} />}>
          <Route path="/portal/*" element={<CustomerPortal />} />
        </Route>

        {/* --- Protected Admin Routes --- */}
        <Route
          element={
            <PrivateRoute
              allowedRoles={["admin", "manager", "agent", "staff"]}
            />
          }
        >
          <Route path="/admin/dashboard/*" element={<AdminDashboard />} />
        </Route>

        {/* --- Default Routes --- */}
        <Route path="/" element={<Navigate to="/customer/signup" replace />} />
        <Route
          path="/unauthorized"
          element={<div>Access Denied. Insufficient Role.</div>}
        />
        {/* ... add customer routes later ... */}
      </Routes>
    </Router>
  );
}

export default App;

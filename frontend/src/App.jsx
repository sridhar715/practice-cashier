import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import Layout from "./components/Layout.jsx";
import Login from "./pages/Login.jsx";
import Billing from "./pages/Billing.jsx";
import Sales from "./pages/Sales.jsx";
import Shift from "./pages/Shift.jsx";
import Products from "./pages/Products.jsx";
import Dashboard from "./pages/Dashboard.jsx";

function RequireAuth() {
  const { user } = useAuth();
  return user ? <Layout><Outlet /></Layout> : <Navigate to="/login" replace />;
}

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<Billing />} />
        <Route path="/sales" element={<Sales />} />
        <Route path="/shift" element={<Shift />} />
        <Route path="/products" element={<Products />} />
        <Route path="/dashboard" element={<Dashboard />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

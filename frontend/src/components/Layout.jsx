import { NavLink } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { STORE_NAME } from "../utils";

const links = [
  ["/", "Billing"],
  ["/sales", "Sales"],
  ["/shift", "Shift & cash"],
  ["/products", "Products"],
  ["/dashboard", "Day summary"],
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  return (
    <div className="app">
      <aside className="rail">
        <div className="brand">{STORE_NAME}</div>
        <nav>
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => (isActive ? "active" : "")}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="who">
          <div>{user.name}</div>
          <small>{user.is_staff ? "Manager" : "Cashier"}</small>
          <button className="btn ghost-light" onClick={logout}>Sign out</button>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}

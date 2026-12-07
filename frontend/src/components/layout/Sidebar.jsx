import { Link, NavLink } from "react-router-dom";

export default function Sidebar({
  id,
  role,
  workspace,
  isOpen,
  onNavigate,
  onLogout,
}) {
  return (
    <aside
      aria-label={`${workspace.label} workspace navigation`}
      className={`app-sidebar${isOpen ? " app-sidebar--open" : ""}`}
      id={id}
    >
      <Link
        aria-label={`SmartFund ${workspace.label.toLowerCase()} overview`}
        className="brand-lockup"
        onClick={onNavigate}
        to={`/${role}`}
      >
        <span aria-hidden="true" className="brand-mark">
          S
        </span>
        <span className="brand-name">
          SmartFund
          <span className="brand-caption">CAPITAL, IN CONTEXT</span>
        </span>
      </Link>

      <div className="sidebar-section-label">WORKSPACE</div>
      <div className="sidebar-role">
        <span className="sidebar-role-indicator" />
        <span>{workspace.workspace}</span>
      </div>

      <nav aria-label={`${workspace.label} sections`} className="sidebar-nav">
        {workspace.items.map((item) => (
          <NavLink
            className={({ isActive }) =>
              `sidebar-link${isActive ? " sidebar-link--active" : ""}`
            }
            end={item.path === `/${role}`}
            key={item.path}
            onClick={onNavigate}
            to={item.path}
          >
            <span aria-hidden="true" className="sidebar-link-marker" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-note">
        <span className="sidebar-note-label">SMARTFUND / FOUNDATION</span>
        <p>Considered capital begins with clearer context.</p>
        <span className="sidebar-note-index">01 — 03</span>
      </div>

      <button className="sidebar-logout" onClick={onLogout} type="button">
        <svg
          aria-hidden="true"
          fill="none"
          focusable="false"
          viewBox="0 0 24 24"
        >
          <path
            d="M10 17l5-5-5-5m5 5H3m9-9h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-8"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.7"
          />
        </svg>
        <span>Log out</span>
      </button>
    </aside>
  );
}

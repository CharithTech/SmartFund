import { useAuth } from "../../auth/AuthContext";

const roleLabels = {
  admin: "Admin",
  startup: "Startup",
  investor: "Investor",
};

export default function WorkspaceHeader({
  currentItem,
  isMobileNavigationOpen,
  onToggleNavigation,
  workspace,
}) {
  const { user } = useAuth();
  const roleLabel = roleLabels[user?.role] ?? "";

  return (
    <header className="workspace-header">
      <div className="header-title-group">
        <button
          aria-controls="primary-navigation"
          aria-expanded={isMobileNavigationOpen}
          aria-label={
            isMobileNavigationOpen ? "Close navigation" : "Open navigation"
          }
          className="mobile-navigation-toggle"
          onClick={onToggleNavigation}
          type="button"
        >
          <span />
          <span />
          <span />
        </button>
        <div>
          <p className="header-eyebrow">{workspace.label} workspace</p>
          <h1 className="header-title">{currentItem.label}</h1>
        </div>
      </div>

      <div className="header-tools">
        <span
          aria-label={`Signed-in role: ${roleLabel}`}
          className="workspace-role-indicator"
        >
          {roleLabel}
        </span>
      </div>
    </header>
  );
}

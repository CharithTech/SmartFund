import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { getNavigationItem, getRoleForPath, navigationByRole } from "../../utils/navigation";
import Sidebar from "./Sidebar";
import WorkspaceHeader from "./WorkspaceHeader";

export default function AppShell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const role = getRoleForPath(pathname);
  const workspace = navigationByRole[role];
  const currentItem = getNavigationItem(role, pathname);
  const [isMobileNavigationOpen, setIsMobileNavigationOpen] = useState(false);

  function handleLogout() {
    signOut();
    setIsMobileNavigationOpen(false);
    navigate("/login", { replace: true });
  }

  useEffect(() => {
    setIsMobileNavigationOpen(false);
  }, [pathname]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Sidebar
        id="primary-navigation"
        role={role}
        workspace={workspace}
        isOpen={isMobileNavigationOpen}
        onLogout={handleLogout}
        onNavigate={() => setIsMobileNavigationOpen(false)}
      />
      {isMobileNavigationOpen && (
        <button
          aria-label="Close navigation"
          className="sidebar-backdrop"
          onClick={() => setIsMobileNavigationOpen(false)}
          type="button"
        />
      )}
      <div className="workspace">
        <WorkspaceHeader
          currentItem={currentItem}
          isMobileNavigationOpen={isMobileNavigationOpen}
          onToggleNavigation={() =>
            setIsMobileNavigationOpen((isOpen) => !isOpen)
          }
          workspace={workspace}
        />
        <main className="workspace-content" id="main-content">
          <Outlet />
        </main>
        <footer className="workspace-footer">
          <span>SmartFund</span>
          <span>Stage 01 · Workspace foundation</span>
        </footer>
      </div>
    </div>
  );
}

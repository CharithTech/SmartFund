import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { getRoleHomePath } from "../../services/authService";

export default function ProtectedRoute({ role }) {
  const { status, user, sessionNotice } = useAuth();
  const location = useLocation();

  if (status === "checking" || status === "authenticating") {
    return (
      <div aria-live="polite" className="route-loading" role="status">
        Checking your SmartFund workspace…
      </div>
    );
  }

  if (status !== "authenticated" || user === null) {
    return (
      <Navigate
        replace
        state={{ from: location, notice: sessionNotice }}
        to="/login"
      />
    );
  }

  const homePath = getRoleHomePath(user.role);
  if (homePath === null) {
    return (
      <Navigate
        replace
        state={{
          notice: "This account role is not supported. Contact an administrator.",
        }}
        to="/login"
      />
    );
  }

  if (user.role !== role) {
    return <Navigate replace to={homePath} />;
  }

  return <Outlet />;
}

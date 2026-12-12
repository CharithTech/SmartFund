import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import AppShell from "./components/layout/AppShell";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminInvestors from "./pages/admin/AdminInvestors";
import AdminStartups from "./pages/admin/AdminStartups";
import AdminUsers from "./pages/admin/AdminUsers";
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import InvestorDashboard from "./pages/investor/InvestorDashboard";
import InvestorMatches from "./pages/investor/InvestorMatches";
import InvestorProfile from "./pages/investor/InvestorProfile";
import InvestorStartups from "./pages/investor/InvestorStartups";
import InvestorConnections from "./pages/investor/InvestorConnections";
import StartupDashboard from "./pages/startup/StartupDashboard";
import StartupInvestors from "./pages/startup/StartupInvestors";
import StartupMatches from "./pages/startup/StartupMatches";
import StartupProfile from "./pages/startup/StartupProfile";
import StartupConnections from "./pages/startup/StartupConnections";
import WorkspacePage from "./pages/WorkspacePage";
import { navigationByRole } from "./utils/navigation";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/" element={<Navigate to="/admin" replace />} />
          {Object.entries(navigationByRole).map(([role, workspace]) => (
            <Route element={<ProtectedRoute role={role} />} key={role}>
              <Route element={<AppShell />}>
                {workspace.items.map((item) => (
                  <Route
                    element={
                      role === "admin" && item.path === "/admin" ? (
                        <AdminDashboard />
                      ) : role === "admin" && item.path === "/admin/users" ? (
                        <AdminUsers />
                      ) : role === "admin" &&
                        item.path === "/admin/startups" ? (
                        <AdminStartups />
                      ) : role === "admin" &&
                        item.path === "/admin/investors" ? (
                        <AdminInvestors />
                      ) : role === "investor" &&
                        item.path === "/investor" ? (
                        <InvestorDashboard />
                      ) : role === "investor" &&
                        item.path === "/investor/profile" ? (
                        <InvestorProfile />
                      ) : role === "investor" &&
                        item.path === "/investor/startups" ? (
                        <InvestorStartups />
                      ) : role === "investor" &&
                        item.path === "/investor/matches" ? (
                        <InvestorMatches />
                      ) : role === "investor" &&
                        item.path === "/investor/connections" ? (
                        <InvestorConnections />
                      ) : role === "startup" && item.path === "/startup" ? (
                        <StartupDashboard />
                      ) : role === "startup" &&
                        item.path === "/startup/profile" ? (
                        <StartupProfile />
                      ) : role === "startup" &&
                        item.path === "/startup/investors" ? (
                        <StartupInvestors />
                      ) : role === "startup" &&
                        item.path === "/startup/matches" ? (
                        <StartupMatches />
                      ) : role === "startup" &&
                        item.path === "/startup/connections" ? (
                        <StartupConnections />
                      ) : (
                        <WorkspacePage role={role} item={item} />
                      )
                    }
                    key={item.path}
                    path={item.path.slice(1)}
                  />
                ))}
              </Route>
            </Route>
          ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

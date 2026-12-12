import { useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { getRoleHomePath } from "../../services/authService";

const storyPoints = [
  "Startup context",
  "Investor intent",
  "Relevant discovery",
];

export default function LoginPage() {
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const submissionInProgress = useRef(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { signIn, status, user, sessionNotice } = useAuth();
  const routeNotice =
    typeof location.state?.notice === "string" ? location.state.notice : "";
  const successNotice =
    typeof location.state?.success === "string" ? location.state.success : "";
  const visibleError = error || routeNotice || sessionNotice;

  if (status === "authenticated" && user !== null) {
    const destination = getRoleHomePath(user.role);
    if (destination !== null) {
      return <Navigate replace to={destination} />;
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submissionInProgress.current) {
      return;
    }

    const formData = new FormData(event.currentTarget);
    const email = formData.get("email");
    const password = formData.get("password");
    if (typeof email !== "string" || typeof password !== "string") {
      setError("Enter your email address and password to continue.");
      return;
    }

    submissionInProgress.current = true;
    setIsSubmitting(true);
    setError("");

    try {
      const currentUser = await signIn(email.trim(), password);
      const destination = getRoleHomePath(currentUser.role);
      if (destination === null) {
        setError("This account role is not supported. Contact an administrator.");
        return;
      }
      navigate(destination, { replace: true });
    } catch (signInError) {
      setError(
        signInError instanceof Error
          ? signInError.message
          : "Unable to sign in. Please try again.",
      );
    } finally {
      submissionInProgress.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <a className="skip-link" href="#login-form">
        Skip to sign in
      </a>

      <header className="auth-topbar">
        <div aria-label="SmartFund" className="auth-brand">
          <span aria-hidden="true" className="auth-brand-mark">
            S
          </span>
          <span className="auth-brand-name">
            SmartFund
            <span>CAPITAL, IN CONTEXT</span>
          </span>
        </div>
        <span className="auth-topbar-note">SMARTFUND / WORKSPACE</span>
      </header>

      <div className="auth-layout">
        <section aria-labelledby="login-heading" className="auth-form-panel">
          <div className="auth-form-content">
            <p className="eyebrow">WORKSPACE ACCESS</p>
            <h1 id="login-heading">Welcome back</h1>
            <p className="auth-intro">
              Sign in to continue to your SmartFund workspace.
            </p>

            {visibleError && (
              <p className="auth-error-message" role="alert">
                {visibleError}
              </p>
            )}

            <form
              aria-busy={isSubmitting}
              aria-describedby="sign-in-note"
              className="login-form"
              id="login-form"
              onSubmit={handleSubmit}
              onChange={() => {
                if (error) {
                  setError("");
                }
              }}
            >
              <div className="auth-field">
                <label htmlFor="email">Email address</label>
                <input
                  autoComplete="email"
                  autoCapitalize="none"
                  className="auth-input"
                  id="email"
                  name="email"
                  placeholder="you@company.com"
                  required
                  spellCheck="false"
                  type="email"
                />
              </div>

              <div className="auth-field">
                <label htmlFor="password">Password</label>
                <div className="password-input-wrap">
                  <input
                    autoComplete="current-password"
                    className="auth-input"
                    id="password"
                    name="password"
                    required
                    type={isPasswordVisible ? "text" : "password"}
                  />
                  <button
                    aria-label={
                      isPasswordVisible ? "Hide password" : "Show password"
                    }
                    aria-pressed={isPasswordVisible}
                    className="password-visibility-toggle"
                    onClick={() =>
                      setIsPasswordVisible((isVisible) => !isVisible)
                    }
                    type="button"
                  >
                    {isPasswordVisible ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <button
                aria-describedby="sign-in-note"
                className="auth-submit"
                disabled={
                  isSubmitting ||
                  status === "checking" ||
                  status === "authenticating"
                }
                type="submit"
              >
                {isSubmitting ? "Signing In…" : "Sign In"}
              </button>
              <p className="auth-form-note" id="sign-in-note">
                You will continue to the workspace for your account role.
              </p>
            </form>

            {successNotice && !visibleError && (
              <p className="auth-success-message" role="status">
                {successNotice}
              </p>
            )}

            <p className="registration-placeholder">
              Don&apos;t have an account?{" "}
              <Link to="/register">Sign up</Link>
            </p>
          </div>
        </section>

        <aside aria-label="About SmartFund" className="auth-story">
          <div className="auth-story-content">
            <p className="auth-story-kicker">A SHARED POINT OF VIEW</p>
            <h2>Good decisions begin with a fuller picture.</h2>
            <p className="auth-story-description">
              A thoughtful workspace for the context behind a funding
              relationship.
            </p>
            <div className="auth-story-list">
              {storyPoints.map((point, index) => (
                <div className="auth-story-row" key={point}>
                  <span className="auth-story-number">
                    0{index + 1}
                  </span>
                  <span>{point}</span>
                  <span aria-hidden="true" className="auth-story-rule" />
                </div>
              ))}
            </div>
            <div className="auth-story-footer">
              <span>SMARTFUND</span>
              <span>CAPITAL, IN CONTEXT</span>
            </div>
          </div>
        </aside>
      </div>

      <footer className="auth-footer">
        <span>SmartFund</span>
        <span>Workspace foundation preview</span>
      </footer>
    </main>
  );
}

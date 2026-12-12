import { useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { ApiError } from "../../services/apiClient";
import { getRoleHomePath, registerAccount } from "../../services/authService";
import { validateRegistration } from "../../utils/registration";

const storyPoints = [
  "A focused profile",
  "Relevant discovery",
  "Better introductions",
];

const registrationRoles = [
  {
    value: "startup",
    title: "Startup",
    description: "Build your company and find aligned investors.",
  },
  {
    value: "investor",
    title: "Investor",
    description: "Discover startups that fit your investment focus.",
  },
];

function getBackendFieldErrors(error) {
  if (!(error instanceof ApiError) || !Array.isArray(error.detail)) {
    return {};
  }

  const fieldErrors = {};
  for (const issue of error.detail) {
    const field = Array.isArray(issue?.loc) ? issue.loc[1] : null;
    if (field === "full_name") {
      fieldErrors.full_name =
        "Enter a valid full name (255 characters or fewer).";
    } else if (field === "email") {
      fieldErrors.email = "Enter a valid email address.";
    } else if (field === "password") {
      fieldErrors.password = "Password must be at least 8 characters.";
    } else if (field === "role") {
      fieldErrors.role = "Choose Startup or Investor.";
    }
  }

  return fieldErrors;
}

function getRegistrationError(error) {
  if (error instanceof ApiError && error.status === 409) {
    return "An account with this email already exists. Sign in or use another email address.";
  }
  if (error instanceof ApiError && error.status === 0) {
    return error.message;
  }
  if (error instanceof ApiError && error.status >= 500) {
    return "SmartFund could not create your account right now. Please try again.";
  }
  if (error instanceof ApiError && error.status >= 400) {
    return (
      error.message ||
      "SmartFund could not create your account. Please try again."
    );
  }
  return "Unable to create your account. Please try again.";
}

export default function RegisterPage() {
  const [selectedRole, setSelectedRole] = useState("startup");
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const submissionInProgress = useRef(false);
  const navigate = useNavigate();
  const { status, user } = useAuth();

  if (status === "checking" || status === "authenticating") {
    return (
      <div aria-live="polite" className="route-loading" role="status">
        Checking your SmartFund workspace…
      </div>
    );
  }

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
    const values = {
      full_name: String(formData.get("full_name") ?? ""),
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      confirm_password: String(formData.get("confirm_password") ?? ""),
      role: selectedRole,
    };
    const validationErrors = validateRegistration(values);
    setFieldErrors(validationErrors);
    setError("");

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    submissionInProgress.current = true;
    setIsSubmitting(true);

    try {
      await registerAccount({
        full_name: values.full_name.trim(),
        email: values.email.trim(),
        password: values.password,
        role: values.role,
      });
      navigate("/login", {
        replace: true,
        state: {
          success: "Your account has been created. Sign in to continue.",
        },
      });
    } catch (registrationError) {
      const backendErrors = getBackendFieldErrors(registrationError);
      if (Object.keys(backendErrors).length > 0) {
        setFieldErrors(backendErrors);
      }
      setError(getRegistrationError(registrationError));
    } finally {
      submissionInProgress.current = false;
      setIsSubmitting(false);
    }
  }

  function clearFieldError(field) {
    setFieldErrors((previous) => {
      if (!previous[field]) {
        return previous;
      }
      const next = { ...previous };
      delete next[field];
      return next;
    });
    if (error) {
      setError("");
    }
  }

  return (
    <main className="auth-page">
      <a className="skip-link" href="#register-form">
        Skip to account creation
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
        <span className="auth-topbar-note">SMARTFUND / CREATE ACCOUNT</span>
      </header>

      <div className="auth-layout auth-layout--register">
        <section aria-labelledby="register-heading" className="auth-form-panel">
          <div className="auth-form-content">
            <p className="eyebrow">A THOUGHTFUL PLACE TO BEGIN</p>
            <h1 id="register-heading">Create your account</h1>
            <p className="auth-intro">
              Join SmartFund to build your profile and find relevant
              connections.
            </p>

            {error && (
              <p className="auth-error-message" role="alert">
                {error}
              </p>
            )}

            <form
              aria-busy={isSubmitting}
              className="login-form register-form"
              id="register-form"
              noValidate
              onChange={(event) => clearFieldError(event.target.name)}
              onSubmit={handleSubmit}
            >
              <div className="auth-field">
                <label htmlFor="full_name">Full name</label>
                <input
                  autoComplete="name"
                  aria-describedby={
                    fieldErrors.full_name ? "full-name-error" : undefined
                  }
                  aria-invalid={Boolean(fieldErrors.full_name)}
                  className="auth-input"
                  id="full_name"
                  maxLength={510}
                  name="full_name"
                  placeholder="Your name"
                  required
                  type="text"
                />
                {fieldErrors.full_name && (
                  <p className="auth-field-error" id="full-name-error">
                    {fieldErrors.full_name}
                  </p>
                )}
              </div>

              <div className="auth-field">
                <label htmlFor="register-email">Email address</label>
                <input
                  autoCapitalize="none"
                  autoComplete="email"
                  aria-describedby={
                    fieldErrors.email ? "register-email-error" : undefined
                  }
                  aria-invalid={Boolean(fieldErrors.email)}
                  className="auth-input"
                  id="register-email"
                  name="email"
                  placeholder="you@company.com"
                  required
                  spellCheck="false"
                  type="email"
                />
                {fieldErrors.email && (
                  <p className="auth-field-error" id="register-email-error">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div className="auth-field">
                <label htmlFor="register-password">Password</label>
                <div className="password-input-wrap">
                  <input
                    autoComplete="new-password"
                    aria-describedby={
                      fieldErrors.password ? "register-password-error" : undefined
                    }
                    aria-invalid={Boolean(fieldErrors.password)}
                    className="auth-input"
                    id="register-password"
                    minLength={8}
                    name="password"
                    required
                    type={isPasswordVisible ? "text" : "password"}
                  />
                  <button
                    aria-label={
                      isPasswordVisible ? "Hide passwords" : "Show passwords"
                    }
                    aria-pressed={isPasswordVisible}
                    className="password-visibility-toggle"
                    onClick={() => setIsPasswordVisible((visible) => !visible)}
                    type="button"
                  >
                    {isPasswordVisible ? "Hide" : "Show"}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="auth-field-error" id="register-password-error">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              <div className="auth-field">
                <label htmlFor="confirm-password">Confirm password</label>
                <div className="password-input-wrap">
                  <input
                    autoComplete="new-password"
                    aria-describedby={
                      fieldErrors.confirm_password
                        ? "confirm-password-error"
                        : undefined
                    }
                    aria-invalid={Boolean(fieldErrors.confirm_password)}
                    className="auth-input"
                    id="confirm-password"
                    name="confirm_password"
                    required
                    type={isPasswordVisible ? "text" : "password"}
                  />
                </div>
                {fieldErrors.confirm_password && (
                  <p className="auth-field-error" id="confirm-password-error">
                    {fieldErrors.confirm_password}
                  </p>
                )}
              </div>

              <fieldset
                aria-describedby={fieldErrors.role ? "role-error" : undefined}
                aria-invalid={Boolean(fieldErrors.role)}
                className="auth-role-fieldset"
              >
                <legend>Choose your account type</legend>
                <div className="auth-role-grid">
                  {registrationRoles.map((role) => (
                    <label className="auth-role-card" key={role.value}>
                      <input
                        checked={selectedRole === role.value}
                        name="role"
                        onChange={() => {
                          setSelectedRole(role.value);
                          clearFieldError("role");
                        }}
                        required={role.value === "startup"}
                        type="radio"
                        value={role.value}
                      />
                      <span className="auth-role-card-title">{role.title}</span>
                      <span className="auth-role-card-description">
                        {role.description}
                      </span>
                    </label>
                  ))}
                </div>
                {fieldErrors.role && (
                  <p className="auth-field-error" id="role-error">
                    {fieldErrors.role}
                  </p>
                )}
              </fieldset>

              <button
                className="auth-submit"
                disabled={isSubmitting}
                type="submit"
              >
                {isSubmitting ? "Creating Account…" : "Create Account"}
              </button>
              <p className="auth-form-note">
                You can create your Startup or Investor profile after signing
                in.
              </p>
            </form>

            <p className="registration-placeholder">
              Already have an account? <Link to="/login">Sign in</Link>
            </p>
          </div>
        </section>

        <aside aria-label="About SmartFund" className="auth-story">
          <div className="auth-story-content">
            <p className="auth-story-kicker">A SHARED POINT OF VIEW</p>
            <h2>Start with the context that matters.</h2>
            <p className="auth-story-description">
              A considered workspace for the people and ideas behind a funding
              relationship.
            </p>
            <div className="auth-story-list">
              {storyPoints.map((point, index) => (
                <div className="auth-story-row" key={point}>
                  <span className="auth-story-number">0{index + 1}</span>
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

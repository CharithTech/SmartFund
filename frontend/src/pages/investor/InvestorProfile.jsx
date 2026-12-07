import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, apiRequest } from "../../services/apiClient";
import { formatIndianAmount, validateFinancialAmount } from "../../utils/financial";

const investorTypes = ["Angel", "VC", "Corporate VC"];
const initialForm = {
  investor_name: "",
  investor_type: "",
  description: "",
  preferred_sectors: "",
  preferred_stages: "",
  min_investment: "",
  max_investment: "",
  preferred_geography: "",
  portfolio_companies: "",
  website: "",
  is_discoverable: false,
  confirm_min_investment_inr: false,
  confirm_max_investment_inr: false,
};

const fieldLabels = {
  investor_name: "Investor name",
  investor_type: "Investor type",
  description: "Description",
  preferred_sectors: "Preferred sectors",
  preferred_stages: "Preferred funding stages",
  min_investment: "Minimum investment (INR)",
  max_investment: "Maximum investment (INR)",
  preferred_geography: "Preferred geography",
  portfolio_companies: "Portfolio companies",
  website: "Website",
  is_discoverable: "Discoverability",
};

const decimalPattern = /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/;

class InvalidInvestorProfileError extends Error {
  constructor() {
    super("SmartFund returned investor profile data in an unexpected format.");
    this.name = "InvalidInvestorProfileError";
  }
}

function isOptionalText(value) {
  return value === null || typeof value === "string";
}

function isOptionalAmount(value) {
  if (value === null) {
    return true;
  }
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  return typeof value === "string" && decimalPattern.test(value);
}

function parseInvestorProfile(profile) {
  if (
    typeof profile !== "object" ||
    profile === null ||
    Array.isArray(profile) ||
    !Number.isSafeInteger(profile.id) ||
    profile.id < 1 ||
    typeof profile.investor_name !== "string" ||
    !investorTypes.includes(profile.investor_type) ||
    typeof profile.description !== "string" ||
    !isOptionalText(profile.preferred_sectors) ||
    !isOptionalText(profile.preferred_stages) ||
    !isOptionalAmount(profile.min_investment) ||
    !isOptionalAmount(profile.max_investment) ||
    !isOptionalText(profile.preferred_geography) ||
    !isOptionalText(profile.portfolio_companies) ||
    !isOptionalText(profile.website) ||
    typeof profile.is_discoverable !== "boolean" ||
    typeof profile.created_at !== "string" ||
    !Number.isFinite(Date.parse(profile.created_at)) ||
    typeof profile.updated_at !== "string" ||
    !Number.isFinite(Date.parse(profile.updated_at))
  ) {
    throw new InvalidInvestorProfileError();
  }

  return profile;
}

function profileToForm(profile) {
  return {
    investor_name: profile.investor_name,
    investor_type: profile.investor_type,
    description: profile.description,
    preferred_sectors: profile.preferred_sectors ?? "",
    preferred_stages: profile.preferred_stages ?? "",
    min_investment:
      profile.min_investment === null ? "" : String(profile.min_investment),
    max_investment:
      profile.max_investment === null ? "" : String(profile.max_investment),
    preferred_geography: profile.preferred_geography ?? "",
    portfolio_companies: profile.portfolio_companies ?? "",
    website: profile.website ?? "",
    is_discoverable: profile.is_discoverable,
    confirm_min_investment_inr: false,
    confirm_max_investment_inr: false,
  };
}

function optionalText(value) {
  const trimmed = value.trim();
  return trimmed || null;
}

function toMinorUnits(value) {
  if (!decimalPattern.test(value)) {
    return null;
  }

  const isNegative = value.startsWith("-");
  const unsignedValue = isNegative ? value.slice(1) : value;
  const [wholePart, fraction = ""] = unsignedValue.split(".");
  if (fraction.length > 2) {
    return null;
  }

  const normalizedWhole = (wholePart || "0").replace(/^0+(?=\d)/, "");
  if (normalizedWhole.length > 16) {
    return null;
  }

  const whole = BigInt(normalizedWhole || "0");
  const minor = BigInt((fraction + "00").slice(0, 2));
  const amount = whole * 100n + minor;
  return isNegative ? -amount : amount;
}

function getSafeWebsiteUrl(value) {
  const website = typeof value === "string" ? value.trim() : "";
  if (!website) {
    return null;
  }

  try {
    const url = new URL(website);
    return ["http:", "https:"].includes(url.protocol) && url.hostname
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function buildPayload(form, originalProfile = null) {
  const errors = {};
  const investorName = form.investor_name.trim();
  const preferredGeography = form.preferred_geography.trim();
  const website = form.website.trim();

  if (!investorName) {
    errors.investor_name = "Investor name is required.";
  } else if (investorName.length > 255) {
    errors.investor_name = "Investor name must be 255 characters or fewer.";
  }

  if (!investorTypes.includes(form.investor_type)) {
    errors.investor_type = "Select an investor type.";
  }

  if (preferredGeography.length > 255) {
    errors.preferred_geography =
      "Preferred geography must be 255 characters or fewer.";
  }

  if (website.length > 2048) {
    errors.website = "Website must be 2048 characters or fewer.";
  } else if (website && !getSafeWebsiteUrl(website)) {
    errors.website = "Enter a valid website address beginning with HTTP or HTTPS.";
  }

  const amounts = {};
  for (const field of ["min_investment", "max_investment"]) {
    const value = form[field].trim();
    if (!value) {
      amounts[field] = null;
      continue;
    }

    const validationError = validateFinancialAmount(value);
    if (validationError) {
      errors[field] = validationError;
      continue;
    }

    amounts[field] = value;
  }

  if (
    errors.min_investment === undefined &&
    errors.max_investment === undefined &&
    amounts.min_investment !== null &&
    amounts.max_investment !== null &&
    toMinorUnits(amounts.min_investment) > toMinorUnits(amounts.max_investment)
  ) {
    errors.max_investment =
      "Maximum investment must be greater than or equal to the minimum.";
  }

  const payload = {
    investor_name: investorName,
    investor_type: form.investor_type,
    description: form.description,
    preferred_sectors: optionalText(form.preferred_sectors),
    preferred_stages: optionalText(form.preferred_stages),
    min_investment: amounts.min_investment ?? null,
    max_investment: amounts.max_investment ?? null,
    preferred_geography: optionalText(form.preferred_geography),
    portfolio_companies: optionalText(form.portfolio_companies),
    website: optionalText(form.website),
    is_discoverable: form.is_discoverable,
    confirm_min_investment_inr: form.confirm_min_investment_inr,
    confirm_max_investment_inr: form.confirm_max_investment_inr,
  };

  if (originalProfile) {
    const requiredTextFields = [
      "investor_name",
      "investor_type",
      "description",
    ];
    for (const field of requiredTextFields) {
      if (form[field] === (originalProfile[field] ?? "")) {
        payload[field] = originalProfile[field];
      }
    }

    const optionalTextFields = [
      "preferred_sectors",
      "preferred_stages",
      "preferred_geography",
      "portfolio_companies",
      "website",
    ];
    for (const field of optionalTextFields) {
      if (
        form[field] === (originalProfile[field] ?? "") &&
        typeof originalProfile[field] === "string" &&
        originalProfile[field].trim()
      ) {
        payload[field] = originalProfile[field];
      }
    }

    for (const field of ["min_investment", "max_investment"]) {
      const originalValue =
        originalProfile[field] === null
          ? ""
          : String(originalProfile[field]);
      if (form[field] === originalValue) {
        payload[field] =
          originalProfile[field] === null ? null : originalValue;
      }
    }
  }

  return { errors, payload };
}

function validationErrorsFrom(error) {
  if (!(error instanceof ApiError) || !Array.isArray(error.detail)) {
    return {};
  }

  return error.detail.reduce((errors, issue) => {
    if (
      typeof issue !== "object" ||
      issue === null ||
      !Array.isArray(issue.loc) ||
      typeof issue.msg !== "string"
    ) {
      return errors;
    }

    const field = issue.loc[issue.loc.length - 1];
    if (typeof field === "string" && fieldLabels[field]) {
      errors[field] = errors[field]
        ? `${errors[field]} ${issue.msg}`
        : issue.msg;
    }
    return errors;
  }, {});
}

function getLoadErrorMessage(error) {
  if (error instanceof InvalidInvestorProfileError) {
    return error.message;
  }
  if (error instanceof ApiError && error.status === 401) {
    return "Your session could not be verified. Please sign in again and retry.";
  }
  if (error instanceof ApiError && error.status === 403) {
    return "Your account is not authorized to view this investor profile.";
  }
  if (
    error instanceof ApiError &&
    error.message.startsWith("Unable to reach SmartFund.")
  ) {
    return error.message;
  }
  return "SmartFund could not load your profile. Please try again.";
}

function formatAmount(value) {
  return formatIndianAmount(value);
}

function displayText(value) {
  return typeof value === "string" && value.trim()
    ? value
    : "Not specified";
}

function InvestorProfileDetail({ label, value, wide = false }) {
  return (
    <div
      className={`investor-profile-detail${wide ? " investor-profile-detail--wide" : ""}`}
    >
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function FormField({ children, error, id, label, optional = false, wide = false }) {
  const descriptionIds = error ? `${id}-error` : undefined;

  return (
    <div
      className={`investor-profile-field${wide ? " investor-profile-field--wide" : ""}`}
    >
      <label htmlFor={id}>
        {label}
        {optional && (
          <span className="investor-profile-optional">Optional</span>
        )}
      </label>
      {children(descriptionIds, Boolean(error))}
      {error && (
        <p className="investor-profile-field-error" id={descriptionIds}>
          {error}
        </p>
      )}
    </div>
  );
}

function LoadingProfile() {
  return (
    <div className="startup-investors-feedback" role="status">
      <span aria-hidden="true" className="admin-users-loading-mark" />
      <p>Loading your investor profile…</p>
    </div>
  );
}

export default function InvestorProfile() {
  const [profileState, setProfileState] = useState({ status: "loading" });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [form, setForm] = useState(initialForm);
  const [isEditing, setIsEditing] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [requestError, setRequestError] = useState("");
  const [errorKind, setErrorKind] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submissionInProgress = useRef(false);

  useEffect(() => {
    let isCurrentRequest = true;

    async function loadProfile() {
      setProfileState({ status: "loading" });
      try {
        const response = await apiRequest("/api/investors/profile", {
          authenticated: true,
        });
        const profile = parseInvestorProfile(response);
        if (isCurrentRequest) {
          setProfileState({ status: "success", profile });
          setForm(profileToForm(profile));
          setIsEditing(false);
          setFieldErrors({});
          setRequestError("");
          setErrorKind("");
        }
      } catch (error) {
        if (!isCurrentRequest) {
          return;
        }

        if (error instanceof ApiError && error.status === 404) {
          setProfileState({ status: "missing" });
          setIsEditing(false);
          return;
        }

        setProfileState({
          status: "error",
          message: getLoadErrorMessage(error),
        });
      }
    }

    loadProfile();
    return () => {
      isCurrentRequest = false;
    };
  }, [loadAttempt]);

  const baselineForm =
    profileState.status === "success"
      ? profileToForm(profileState.profile)
      : initialForm;
  const hasUnsavedChanges =
    JSON.stringify(form) !== JSON.stringify(baselineForm) &&
    (profileState.status === "missing" || isEditing);

  useEffect(() => {
    if (!hasUnsavedChanges) {
      return undefined;
    }

    function confirmBeforeUnload(event) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", confirmBeforeUnload);
    return () =>
      window.removeEventListener("beforeunload", confirmBeforeUnload);
  }, [hasUnsavedChanges]);

  function handleRetryLoad() {
    if (
      hasUnsavedChanges &&
      !window.confirm(
        "Reloading your profile will discard unsaved changes. Continue?",
      )
    ) {
      return;
    }

    setRequestError("");
    setErrorKind("");
    setSuccessMessage("");
    setProfileState({ status: "loading" });
    setLoadAttempt((attempt) => attempt + 1);
  }

  function handleChange(event) {
    const { checked, name, type, value } = event.target;
    setForm((currentForm) => ({
      ...currentForm,
      [name]: type === "checkbox" ? checked : value,
    }));
    setFieldErrors((currentErrors) => {
      if (!currentErrors[name]) {
        return currentErrors;
      }
      const nextErrors = { ...currentErrors };
      delete nextErrors[name];
      return nextErrors;
    });
    setRequestError("");
    setErrorKind("");
    setSuccessMessage("");
  }

  function handleStartEdit() {
    if (profileState.status !== "success") {
      return;
    }
    setForm(profileToForm(profileState.profile));
    setFieldErrors({});
    setRequestError("");
    setErrorKind("");
    setSuccessMessage("");
    setIsEditing(true);
  }

  function handleCancelEdit() {
    if (
      hasUnsavedChanges &&
      !window.confirm("Discard your unsaved investor profile changes?")
    ) {
      return;
    }

    if (profileState.status === "success") {
      setForm(profileToForm(profileState.profile));
    }
    setFieldErrors({});
    setRequestError("");
    setErrorKind("");
    setIsEditing(false);
  }

  function handleDashboardLink(event) {
    if (
      hasUnsavedChanges &&
      !window.confirm(
        "Discard your unsaved investor profile changes and leave this page?",
      )
    ) {
      event.preventDefault();
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submissionInProgress.current) {
      return;
    }

    let method;
    if (profileState.status === "missing") {
      method = "POST";
    } else if (profileState.status === "success" && isEditing) {
      method = "PUT";
    } else {
      return;
    }

    const originalProfile =
      method === "PUT" && profileState.status === "success"
        ? profileState.profile
        : null;
    const { errors, payload } = buildPayload(form, originalProfile);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setRequestError("Review the highlighted fields before continuing.");
      setErrorKind("validation");
      return;
    }

    submissionInProgress.current = true;
    setIsSubmitting(true);
    setFieldErrors({});
    setRequestError("");
    setErrorKind("");
    setSuccessMessage("");

    try {
      const response = await apiRequest("/api/investors/profile", {
        method,
        body: payload,
        authenticated: true,
      });

      let profile;
      try {
        profile = parseInvestorProfile(response);
      } catch {
        setRequestError(
          method === "POST"
            ? "The profile may have been created, but SmartFund returned an invalid response. Reload your profile before trying again."
            : "Your changes may have been saved, but SmartFund returned an invalid response. Reload your profile before trying again.",
        );
        setErrorKind("response");
        return;
      }

      setProfileState({ status: "success", profile });
      setForm(profileToForm(profile));
      setFieldErrors({});
      setIsEditing(false);
      setSuccessMessage(
        method === "POST"
          ? "Your investor profile was created successfully."
          : "Your investor profile was updated successfully.",
      );
    } catch (error) {
      if (method === "PUT" && error instanceof ApiError && error.status === 404) {
        setRequestError(
          "This investor profile no longer exists. Your entered values are preserved; reload the profile to check its current state.",
        );
        setErrorKind("profile-missing");
      } else if (
        method === "POST" &&
        error instanceof ApiError &&
        error.status === 409
      ) {
        setRequestError(
          "An investor profile already exists for your account. Your entered values are preserved.",
        );
        setErrorKind("conflict");
      } else if (error instanceof ApiError && error.status === 422) {
        const validationErrors = validationErrorsFrom(error);
        setFieldErrors(validationErrors);
        setRequestError(
          Object.keys(validationErrors).length > 0
            ? "Some details need attention. Review the highlighted fields."
            : "Some profile details did not pass validation. Review your entries and try again.",
        );
        setErrorKind("validation");
      } else if (error instanceof ApiError && error.status === 401) {
        setRequestError(
          "Your session could not be verified. Please sign in again before saving your profile.",
        );
        setErrorKind("authorization");
      } else if (error instanceof ApiError && error.status === 403) {
        setRequestError(
          "Your account is not authorized to save this investor profile.",
        );
        setErrorKind("authorization");
      } else if (
        error instanceof ApiError &&
        error.message.startsWith("Unable to reach SmartFund.")
      ) {
        setRequestError(error.message);
        setErrorKind("retryable");
      } else {
        setRequestError(
          "SmartFund could not save your profile. Your entered values are preserved; please try again.",
        );
        setErrorKind("retryable");
      }
    } finally {
      submissionInProgress.current = false;
      setIsSubmitting(false);
    }
  }

  const isFormVisible =
    profileState.status === "missing" ||
    (profileState.status === "success" && isEditing);
  const statusLabel = {
    loading: "Loading profile",
    success: isEditing ? "Editing profile" : "Profile on file",
    missing: "Profile not created",
    error: "Profile unavailable",
  }[profileState.status];
  const statusClass =
    profileState.status === "error"
      ? "error"
      : profileState.status === "success"
        ? "success"
        : "missing";

  return (
    <div className="page-view investor-profile-page">
      <section
        aria-labelledby="investor-profile-title"
        className="startup-dashboard-welcome"
      >
        <div>
          <p className="eyebrow">INVESTOR WORKSPACE / YOUR PROFILE</p>
          <h2 id="investor-profile-title">
            {profileState.status === "success" && !isEditing
              ? "Your investor profile."
              : isEditing
                ? "Review and update your details."
                : "Set your investment focus."}
          </h2>
          <p>
            {profileState.status === "success" && !isEditing
              ? "Review the profile and discoverability setting currently associated with your account."
              : "Share your investment preferences and choose whether startups can discover your profile."}
          </p>
        </div>
        <span
          className={`startup-dashboard-status startup-dashboard-status--${statusClass}`}
        >
          <span aria-hidden="true" />
          {statusLabel}
        </span>
      </section>

      {profileState.status === "loading" && <LoadingProfile />}

      {profileState.status === "error" && (
        <div className="admin-statistics-error" role="alert">
          <p>{profileState.message}</p>
          <button onClick={handleRetryLoad} type="button">
            Retry
          </button>
        </div>
      )}

      {profileState.status === "missing" && (
        <section
          aria-labelledby="investor-profile-empty-title"
          className="investor-profile-empty"
        >
          <span aria-hidden="true" className="startup-dashboard-empty-mark">
            SF
          </span>
          <h3 id="investor-profile-empty-title">No investor profile yet</h3>
          <p>
            Create your profile to share your investment focus and manage
            whether startups can find you in the investor directory.
          </p>
        </section>
      )}

      {profileState.status === "success" && !isEditing && (
        <>
          {successMessage && (
            <p className="investor-profile-success" role="status">
              {successMessage}
            </p>
          )}
          <section
            aria-labelledby="investor-profile-view-title"
            className="investor-profile-card"
          >
            <header className="investor-profile-card-heading">
              <div>
                <p className="eyebrow">PROFILE DETAILS</p>
                <h3 id="investor-profile-view-title">
                  {displayText(profileState.profile.investor_name)}
                </h3>
                <span className="startup-investor-type">
                  {profileState.profile.investor_type}
                </span>
              </div>
              <button
                className="startup-dashboard-action"
                onClick={handleStartEdit}
                type="button"
              >
                Edit Profile
              </button>
            </header>

            <section
              aria-labelledby="investor-profile-description-title"
              className="investor-profile-description"
            >
              <h4 id="investor-profile-description-title">About</h4>
              <p>{displayText(profileState.profile.description)}</p>
            </section>

            <dl className="investor-profile-details">
              <InvestorProfileDetail
                label="Preferred sectors"
                value={displayText(profileState.profile.preferred_sectors)}
              />
              <InvestorProfileDetail
                label="Preferred funding stages"
                value={displayText(profileState.profile.preferred_stages)}
              />
              <InvestorProfileDetail
                label="Minimum investment (currency unverified)"
                value={formatAmount(profileState.profile.min_investment)}
              />
              <InvestorProfileDetail
                label="Maximum investment (currency unverified)"
                value={formatAmount(profileState.profile.max_investment)}
              />
              <InvestorProfileDetail
                label="Preferred geography"
                value={displayText(profileState.profile.preferred_geography)}
              />
              <InvestorProfileDetail
                label="Portfolio companies"
                value={displayText(profileState.profile.portfolio_companies)}
                wide
              />
              <InvestorProfileDetail
                label="Website"
                value={
                  getSafeWebsiteUrl(profileState.profile.website) ? (
                    <a
                      href={getSafeWebsiteUrl(profileState.profile.website)}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {profileState.profile.website}
                    </a>
                  ) : (
                    displayText(profileState.profile.website)
                  )
                }
                wide
              />
            </dl>

            <section
              aria-labelledby="investor-profile-discoverability-title"
              className="investor-profile-discoverability investor-profile-discoverability--saved"
            >
              <div className="investor-profile-discoverability-copy">
                <h4 id="investor-profile-discoverability-title">
                  Show my profile to startups
                </h4>
                <p>
                  When enabled, your investor profile can appear in the
                  SmartFund startup investor directory. When disabled, startups
                  cannot discover your profile through this directory.
                </p>
              </div>
              <span
                className={`investor-profile-visibility investor-profile-visibility--${
                  profileState.profile.is_discoverable ? "visible" : "hidden"
                }`}
              >
                {profileState.profile.is_discoverable
                  ? "Discoverable"
                  : "Hidden from startups"}
              </span>
            </section>
          </section>

          <div className="investor-profile-view-actions">
            <Link
              className="startup-profile-cancel"
              onClick={handleDashboardLink}
              to="/investor"
            >
              Back to Dashboard
            </Link>
          </div>
        </>
      )}

      {isFormVisible && (
        <section
          aria-labelledby="investor-profile-form-heading"
          className="investor-profile-card"
        >
          <div className="investor-profile-card-heading">
            <div>
              <p className="eyebrow">
                {isEditing ? "PROFILE DETAILS" : "INVESTOR DETAILS"}
              </p>
              <h3 id="investor-profile-form-heading">
                {isEditing
                  ? "Edit your investor profile"
                  : "Create your investor profile"}
              </h3>
            </div>
            <p>
              Fields marked{" "}
              <span className="startup-profile-optional">Optional</span> can be
              left blank.
            </p>
          </div>

          {requestError && (
            <div
              className={`investor-profile-alert investor-profile-alert--${errorKind}`}
              role="alert"
            >
              <p>{requestError}</p>
              {["conflict", "response", "profile-missing"].includes(
                errorKind,
              ) && (
                <button
                  disabled={isSubmitting}
                  onClick={handleRetryLoad}
                  type="button"
                >
                  Reload profile
                </button>
              )}
            </div>
          )}

          <form
            aria-busy={isSubmitting}
            className="investor-profile-form"
            noValidate
            onSubmit={handleSubmit}
          >
            <section className="investor-profile-section">
              <div className="investor-profile-section-heading">
                <h4>Investor overview</h4>
                <p>Introduce your investment focus and approach.</p>
              </div>
              <div className="investor-profile-grid">
                <FormField
                  error={fieldErrors.investor_name}
                  id="investor_name"
                  label="Investor name"
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="investor-profile-control"
                      disabled={isSubmitting}
                      id="investor_name"
                      maxLength={255}
                      name="investor_name"
                      onChange={handleChange}
                      placeholder="Your name or investment firm"
                      value={form.investor_name}
                    />
                  )}
                </FormField>

                <label htmlFor="confirm_max_investment_inr" style={{ display: "block" }}>
                  <input
                    checked={form.confirm_max_investment_inr}
                    disabled={isSubmitting}
                    id="confirm_max_investment_inr"
                    name="confirm_max_investment_inr"
                    onChange={handleChange}
                    type="checkbox"
                  />{" "}
                  Confirm maximum investment is in INR
                </label>

                <FormField
                  error={fieldErrors.investor_type}
                  id="investor_type"
                  label="Investor type"
                >
                  {(descriptionIds, invalid) => (
                    <select
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="investor-profile-control"
                      disabled={isSubmitting}
                      id="investor_type"
                      name="investor_type"
                      onChange={handleChange}
                      value={form.investor_type}
                    >
                      <option value="">Select an investor type</option>
                      {investorTypes.map((investorType) => (
                        <option key={investorType} value={investorType}>
                          {investorType}
                        </option>
                      ))}
                    </select>
                  )}
                </FormField>

                <FormField
                  error={fieldErrors.description}
                  id="description"
                  label="Description"
                  wide
                >
                  {(descriptionIds, invalid) => (
                    <textarea
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="investor-profile-control investor-profile-control--textarea"
                      disabled={isSubmitting}
                      id="description"
                      name="description"
                      onChange={handleChange}
                      placeholder="Describe your investment approach and what you look for."
                      rows={5}
                      value={form.description}
                    />
                  )}
                </FormField>
              </div>
            </section>

            <section className="investor-profile-section">
              <div className="investor-profile-section-heading">
                <h4>Investment preferences</h4>
                <p>Help startups understand the areas you focus on.</p>
              </div>
              <div className="investor-profile-grid">
                <FormField
                  error={fieldErrors.preferred_sectors}
                  id="preferred_sectors"
                  label="Preferred sectors"
                  optional
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="investor-profile-control"
                      disabled={isSubmitting}
                      id="preferred_sectors"
                      name="preferred_sectors"
                      onChange={handleChange}
                      placeholder="e.g. Climate technology, SaaS"
                      value={form.preferred_sectors}
                    />
                  )}
                </FormField>

                <FormField
                  error={fieldErrors.preferred_stages}
                  id="preferred_stages"
                  label="Preferred funding stages"
                  optional
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="investor-profile-control"
                      disabled={isSubmitting}
                      id="preferred_stages"
                      name="preferred_stages"
                      onChange={handleChange}
                      placeholder="e.g. Pre-seed, Seed"
                      value={form.preferred_stages}
                    />
                  )}
                </FormField>

                <FormField
                  error={fieldErrors.min_investment}
                  helpText="Enter the full amount in INR, with up to two decimal places."
                  id="min_investment"
                  label="Minimum investment (INR)"
                  optional
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="investor-profile-control"
                      disabled={isSubmitting}
                      id="min_investment"
                      inputMode="decimal"
                      name="min_investment"
                      onChange={handleChange}
                      placeholder="Amount in INR"
                      type="text"
                      value={form.min_investment}
                    />
                  )}
                </FormField>

                <label htmlFor="confirm_min_investment_inr" style={{ display: "block" }}>
                  <input
                    checked={form.confirm_min_investment_inr}
                    disabled={isSubmitting}
                    id="confirm_min_investment_inr"
                    name="confirm_min_investment_inr"
                    onChange={handleChange}
                    type="checkbox"
                  />{" "}
                  Confirm minimum investment is in INR
                </label>

                <FormField
                  error={fieldErrors.max_investment}
                  helpText="Enter the full amount in INR, with up to two decimal places."
                  id="max_investment"
                  label="Maximum investment (INR)"
                  optional
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="investor-profile-control"
                      disabled={isSubmitting}
                      id="max_investment"
                      inputMode="decimal"
                      name="max_investment"
                      onChange={handleChange}
                      placeholder="Amount in INR"
                      type="text"
                      value={form.max_investment}
                    />
                  )}
                </FormField>

                <FormField
                  error={fieldErrors.preferred_geography}
                  id="preferred_geography"
                  label="Preferred geography"
                  optional
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="investor-profile-control"
                      disabled={isSubmitting}
                      id="preferred_geography"
                      maxLength={255}
                      name="preferred_geography"
                      onChange={handleChange}
                      placeholder="e.g. India, South Asia"
                      value={form.preferred_geography}
                    />
                  )}
                </FormField>

                <FormField
                  error={fieldErrors.portfolio_companies}
                  id="portfolio_companies"
                  label="Portfolio companies"
                  optional
                  wide
                >
                  {(descriptionIds, invalid) => (
                    <textarea
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="investor-profile-control investor-profile-control--textarea"
                      disabled={isSubmitting}
                      id="portfolio_companies"
                      name="portfolio_companies"
                      onChange={handleChange}
                      placeholder="List companies in your portfolio"
                      rows={3}
                      value={form.portfolio_companies}
                    />
                  )}
                </FormField>

                <FormField
                  error={fieldErrors.website}
                  id="website"
                  label="Website"
                  optional
                  wide
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="investor-profile-control"
                      disabled={isSubmitting}
                      id="website"
                      maxLength={2048}
                      name="website"
                      onChange={handleChange}
                      placeholder="https://example.com"
                      type="url"
                      value={form.website}
                    />
                  )}
                </FormField>
              </div>
            </section>

            <section
              aria-labelledby="investor-profile-discoverability-form-title"
              className="investor-profile-discoverability"
            >
              <div className="investor-profile-discoverability-copy">
                <h4 id="investor-profile-discoverability-form-title">
                  Discoverability
                </h4>
                <p id="investor-profile-discoverability-help">
                  When enabled, your investor profile can appear in the
                  SmartFund startup investor directory. When disabled, startups
                  cannot discover your profile through this directory.
                </p>
              </div>
              <div className="investor-profile-discoverability-control">
                <label className="investor-profile-toggle" htmlFor="is_discoverable">
                  <input
                    aria-describedby="investor-profile-discoverability-help"
                    checked={form.is_discoverable}
                    disabled={isSubmitting}
                    id="is_discoverable"
                    name="is_discoverable"
                    onChange={handleChange}
                    type="checkbox"
                  />
                  <span>Show my profile to startups</span>
                </label>
                <span
                  className={`investor-profile-visibility investor-profile-visibility--${
                    form.is_discoverable ? "visible" : "hidden"
                  }`}
                >
                  {form.is_discoverable
                    ? "Discoverable"
                    : "Hidden from startups"}
                </span>
              </div>
            </section>

            <div className="investor-profile-form-footer">
              {isEditing ? (
                <button
                  className="startup-profile-cancel"
                  disabled={isSubmitting}
                  onClick={handleCancelEdit}
                  type="button"
                >
                  Cancel
                </button>
              ) : (
                <Link
                  className="startup-profile-cancel"
                  onClick={handleDashboardLink}
                  to="/investor"
                >
                  Cancel
                </Link>
              )}
              <button
                className="startup-dashboard-action investor-profile-submit"
                disabled={isSubmitting}
                type="submit"
              >
                {isSubmitting
                  ? "Saving…"
                  : profileState.status === "missing"
                    ? "Create Profile"
                    : "Save Changes"}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

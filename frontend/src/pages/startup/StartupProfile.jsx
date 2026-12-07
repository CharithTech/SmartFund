import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, apiRequest } from "../../services/apiClient";
import { parseStartupProfile, ProfileOverview } from "./StartupDashboard";
import { validateFinancialAmount } from "../../utils/financial";

const initialForm = {
  startup_name: "",
  description: "",
  industry: "",
  business_model: "",
  founded_year: "",
  location: "",
  funding_stage: "",
  funding_required: "",
  annual_revenue: "",
  traction_details: "",
  website: "",
  is_discoverable: false,
  confirm_funding_required_inr: false,
  confirm_annual_revenue_inr: false,
};

const fieldLabels = {
  startup_name: "Startup name",
  description: "Description",
  industry: "Industry",
  business_model: "Business model",
  founded_year: "Founded year",
  location: "Location",
  funding_stage: "Funding stage",
  funding_required: "Funding required (INR)",
  annual_revenue: "Annual revenue (INR)",
  traction_details: "Traction details",
  website: "Website",
};

const requiredFields = [
  "startup_name",
  "description",
  "industry",
  "funding_stage",
];

function profileToForm(profile) {
  return {
    startup_name: profile.startup_name,
    description: profile.description,
    industry: profile.industry,
    business_model: profile.business_model ?? "",
    founded_year:
      profile.founded_year === null ? "" : String(profile.founded_year),
    location: profile.location ?? "",
    funding_stage: profile.funding_stage,
    funding_required: profile.funding_required ?? "",
    annual_revenue: profile.annual_revenue ?? "",
    traction_details: profile.traction_details ?? "",
    website: profile.website ?? "",
    is_discoverable: profile.is_discoverable,
    confirm_funding_required_inr: false,
    confirm_annual_revenue_inr: false,
  };
}

function optionalText(value) {
  const trimmed = value.trim();
  return trimmed || null;
}

function buildPayload(form) {
  const errors = {};
  for (const field of requiredFields) {
    if (!form[field].trim()) {
      errors[field] = `${fieldLabels[field]} is required.`;
    }
  }

  const foundedYear = form.founded_year.trim()
    ? Number(form.founded_year)
    : null;
  if (foundedYear !== null && !Number.isSafeInteger(foundedYear)) {
    errors.founded_year = "Enter a whole number for the founded year.";
  }

  for (const field of ["funding_required", "annual_revenue"]) {
    const value = form[field].trim();
    if (value) {
      const error = validateFinancialAmount(value);
      if (error) {
        errors[field] = error;
      }
    }
  }

  const website = form.website.trim();
  if (website) {
    try {
      const parsedWebsite = new URL(website);
      if (
        !["http:", "https:"].includes(parsedWebsite.protocol) ||
        !parsedWebsite.hostname
      ) {
        errors.website = "Enter a valid website URL.";
      }
    } catch {
      errors.website = "Enter a valid website URL.";
    }
  }

  return {
    errors,
    payload: {
      startup_name: form.startup_name.trim(),
      description: form.description.trim(),
      industry: form.industry.trim(),
      business_model: optionalText(form.business_model),
      founded_year: foundedYear,
      location: optionalText(form.location),
      funding_stage: form.funding_stage.trim(),
      funding_required: optionalText(form.funding_required),
      annual_revenue: optionalText(form.annual_revenue),
      traction_details: optionalText(form.traction_details),
      website: optionalText(form.website),
      is_discoverable: form.is_discoverable,
      confirm_funding_required_inr: form.confirm_funding_required_inr,
      confirm_annual_revenue_inr: form.confirm_annual_revenue_inr,
    },
  };
}

function preserveUnchangedProfileValues(payload, form, profile) {
  const preservedPayload = { ...payload };
  const stringFields = [
    "startup_name",
    "description",
    "industry",
    "business_model",
    "location",
    "funding_stage",
    "funding_required",
    "annual_revenue",
    "traction_details",
    "website",
  ];

  for (const field of stringFields) {
    if (form[field] === (profile[field] ?? "")) {
      preservedPayload[field] = profile[field];
    }
  }

  const originalFoundedYear =
    profile.founded_year === null ? "" : String(profile.founded_year);
  if (form.founded_year === originalFoundedYear) {
    preservedPayload.founded_year = profile.founded_year;
  }

  if (form.is_discoverable === profile.is_discoverable) {
    preservedPayload.is_discoverable = profile.is_discoverable;
  }

  return preservedPayload;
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
  if (error instanceof ApiError && error.status === 401) {
    return "Your session could not be verified. Please sign in again and retry.";
  }
  if (error instanceof ApiError && error.status === 403) {
    return "Your account is not authorized to view this startup profile.";
  }
  if (
    error instanceof ApiError &&
    error.message.startsWith("Unable to reach SmartFund.")
  ) {
    return error.message;
  }
  return "SmartFund could not load your profile. Please try again.";
}

function FormField({
  children,
  error,
  helpText,
  id,
  label,
  optional = false,
  wide = false,
}) {
  const descriptionIds = [
    helpText ? `${id}-help` : null,
    error ? `${id}-error` : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={`startup-profile-field${wide ? " startup-profile-field--wide" : ""}`}
    >
      <label htmlFor={id}>
        {label}
        <span
          className={
            optional ? "startup-profile-optional" : "startup-profile-required"
          }
        >
          {optional ? "Optional" : "Required"}
        </span>
      </label>
      {children(descriptionIds || undefined, Boolean(error))}
      {helpText && (
        <p className="startup-profile-help" id={`${id}-help`}>
          {helpText}
        </p>
      )}
      {error && (
        <p className="startup-profile-field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

function LoadingProfile() {
  return (
    <div className="startup-dashboard-feedback" role="status">
      <span aria-hidden="true" className="admin-users-loading-mark" />
      <p>Loading your startup profile…</p>
    </div>
  );
}

export default function StartupProfile() {
  const [profileState, setProfileState] = useState({ status: "loading" });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [form, setForm] = useState(initialForm);
  const [isEditing, setIsEditing] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [requestError, setRequestError] = useState("");
  const [errorKind, setErrorKind] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdProfileName, setCreatedProfileName] = useState(null);
  const submissionInProgress = useRef(false);
  const navigate = useNavigate();

  useEffect(() => {
    let isCurrentRequest = true;

    async function loadProfile() {
      setProfileState({ status: "loading" });
      try {
        const response = await apiRequest("/api/startups/profile", {
          authenticated: true,
        });
        const profile = parseStartupProfile(response);
        if (isCurrentRequest) {
          setProfileState({ status: "success", profile });
          setForm(profileToForm(profile));
          setIsEditing(false);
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

  useEffect(() => {
    if (createdProfileName === null) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      navigate("/startup", { replace: true });
    }, 1100);

    return () => window.clearTimeout(timer);
  }, [createdProfileName, navigate]);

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
      !window.confirm("Discard your unsaved profile changes?")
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
      !window.confirm("Discard your unsaved profile changes and leave this page?")
    ) {
      event.preventDefault();
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submissionInProgress.current || createdProfileName !== null) {
      return;
    }

    let method;
    if (profileState.status === "missing" && !isEditing) {
      method = "POST";
    } else if (profileState.status === "success" && isEditing) {
      method = "PUT";
    } else {
      return;
    }

    const { errors, payload: formPayload } = buildPayload(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setRequestError("Review the highlighted fields before continuing.");
      setErrorKind("validation");
      return;
    }

    const payload =
      method === "PUT"
        ? preserveUnchangedProfileValues(
            formPayload,
            form,
            profileState.profile,
          )
        : formPayload;

    submissionInProgress.current = true;
    setIsSubmitting(true);
    setFieldErrors({});
    setRequestError("");
    setErrorKind("");
    setSuccessMessage("");

    try {
      const response = await apiRequest("/api/startups/profile", {
        method,
        body: payload,
        authenticated: true,
      });

      let profile;
      try {
        profile = parseStartupProfile(response);
      } catch {
        setRequestError(
          method === "POST"
            ? "The profile may have been created, but SmartFund returned an invalid response. Check your dashboard before trying again."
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
          ? "Your startup profile was created successfully."
          : "Your startup profile was updated successfully.",
      );
      if (method === "POST") {
        setCreatedProfileName(profile.startup_name);
      }
    } catch (error) {
      if (method === "PUT" && error instanceof ApiError && error.status === 404) {
        setProfileState({
          status: "gone",
          message:
            "This startup profile no longer exists. Return to your dashboard or check again.",
        });
        setIsEditing(false);
        setErrorKind("profile-missing");
      } else if (method === "POST" && error instanceof ApiError && error.status === 409) {
        setRequestError("A startup profile already exists for your account.");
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
          "Your account is not authorized to save this startup profile.",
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
          "SmartFund could not save your profile. Please try submitting again.",
        );
        setErrorKind("retryable");
      }
    } finally {
      submissionInProgress.current = false;
      setIsSubmitting(false);
    }
  }

  const isLocked = isSubmitting || createdProfileName !== null;
  const isFormVisible =
    profileState.status === "missing" ||
    (profileState.status === "success" && isEditing);
  const pageTitle =
    profileState.status === "success" && !isEditing
      ? "Your company profile."
      : isEditing
        ? "Review and update your details."
        : "Tell your company’s story.";
  const statusLabel = {
    loading: "Loading profile",
    success: isEditing ? "Editing profile" : "Profile on file",
    missing: "Profile not created",
    error: "Profile unavailable",
    gone: "Profile no longer available",
  }[profileState.status];
  const statusClass =
    profileState.status === "error" || profileState.status === "gone"
      ? "error"
      : profileState.status === "success"
        ? "success"
        : "missing";

  return (
    <div className="page-view startup-dashboard startup-profile-page">
      <section
        aria-labelledby="startup-profile-title"
        className="startup-dashboard-welcome"
      >
        <div>
          <p className="eyebrow">STARTUP WORKSPACE / YOUR PROFILE</p>
          <h2 id="startup-profile-title">{pageTitle}</h2>
          <p>
            {profileState.status === "success" && !isEditing
              ? "Review the company information currently associated with your account."
              : "Add the context investors need to understand your company and its funding priorities."}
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

      {profileState.status === "gone" && (
        <section
          aria-labelledby="startup-profile-gone-title"
          className="startup-dashboard-empty"
        >
          <p className="eyebrow">PROFILE NOT FOUND</p>
          <h3 id="startup-profile-gone-title">
            This startup profile is no longer available.
          </h3>
          <p>{profileState.message}</p>
          <div className="startup-profile-gone-actions">
            <Link className="startup-dashboard-action" to="/startup">
              Back to Dashboard
            </Link>
            <button
              className="startup-profile-secondary-action"
              onClick={handleRetryLoad}
              type="button"
            >
              Check again
            </button>
          </div>
        </section>
      )}

      {profileState.status === "success" && !isEditing && (
        <>
          {successMessage && (
            <p className="startup-profile-success" role="status">
              {successMessage}
            </p>
          )}
          <ProfileOverview
            profile={profileState.profile}
            showActions={false}
          />
          <div className="startup-profile-view-actions">
            <Link
              className="startup-profile-cancel"
              onClick={handleDashboardLink}
              to="/startup"
            >
              Back to Dashboard
            </Link>
            <button
              className="startup-dashboard-action"
              onClick={handleStartEdit}
              type="button"
            >
              Edit Profile
            </button>
          </div>
        </>
      )}

      {isFormVisible && (
        <section
          aria-labelledby="startup-profile-form-heading"
          className="startup-profile-card"
        >
          <div className="startup-profile-card-heading">
            <div>
              <p className="eyebrow">
                {isEditing ? "PROFILE DETAILS" : "COMPANY DETAILS"}
              </p>
              <h3 id="startup-profile-form-heading">
                {isEditing ? "Edit your startup profile" : "Create your startup profile"}
              </h3>
            </div>
            <p>
              Fields marked{" "}
              <span className="startup-profile-required">Required</span> must
              be completed.
            </p>
          </div>

          {requestError && (
            <div
              className={`startup-profile-alert startup-profile-alert--${errorKind}`}
              role="alert"
            >
              <p>{requestError}</p>
              {errorKind === "conflict" && (
                <button onClick={handleRetryLoad} type="button">
                  Reload existing profile
                </button>
              )}
              {errorKind === "response" && (
                <Link to="/startup">Check your dashboard</Link>
              )}
            </div>
          )}

          <form
            aria-busy={isSubmitting}
            className="startup-profile-form"
            noValidate
            onSubmit={handleSubmit}
          >
            <div className="startup-profile-section">
              <div className="startup-profile-section-heading">
                <h4>Company overview</h4>
                <p>Start with the essentials of what you are building.</p>
              </div>
              <div className="startup-profile-grid">
                <FormField
                  error={fieldErrors.startup_name}
                  id="startup_name"
                  label="Startup name"
                >
                  {(descriptionIds, invalid) => (
                    <input
                      autoComplete="organization"
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="startup-profile-control"
                      disabled={isLocked}
                      id="startup_name"
                      maxLength={255}
                      minLength={1}
                      name="startup_name"
                      onChange={handleChange}
                      placeholder="Your company name"
                      required
                      value={form.startup_name}
                    />
                  )}
                </FormField>

                <label htmlFor="confirm_annual_revenue_inr" style={{ display: "block" }}>
                  <input
                    checked={form.confirm_annual_revenue_inr}
                    disabled={isLocked}
                    id="confirm_annual_revenue_inr"
                    name="confirm_annual_revenue_inr"
                    onChange={handleChange}
                    type="checkbox"
                  />{" "}
                  Confirm annual revenue is in INR
                </label>

                <FormField
                  error={fieldErrors.industry}
                  id="industry"
                  label="Industry"
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="startup-profile-control"
                      disabled={isLocked}
                      id="industry"
                      maxLength={255}
                      minLength={1}
                      name="industry"
                      onChange={handleChange}
                      placeholder="e.g. Financial technology"
                      required
                      value={form.industry}
                    />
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
                      className="startup-profile-control startup-profile-control--textarea"
                      disabled={isLocked}
                      id="description"
                      name="description"
                      onChange={handleChange}
                      placeholder="Describe your company, product, and the problem you are solving."
                      required
                      rows={5}
                      value={form.description}
                    />
                  )}
                </FormField>

                <FormField
                  error={fieldErrors.business_model}
                  id="business_model"
                  label="Business model"
                  optional
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="startup-profile-control"
                      disabled={isLocked}
                      id="business_model"
                      maxLength={255}
                      name="business_model"
                      onChange={handleChange}
                      placeholder="e.g. Subscription"
                      value={form.business_model}
                    />
                  )}
                </FormField>

                <FormField
                  error={fieldErrors.founded_year}
                  id="founded_year"
                  label="Founded year"
                  optional
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="startup-profile-control"
                      disabled={isLocked}
                      id="founded_year"
                      inputMode="numeric"
                      name="founded_year"
                      onChange={handleChange}
                      placeholder="e.g. 2022"
                      step="1"
                      type="number"
                      value={form.founded_year}
                    />
                  )}
                </FormField>

                <FormField
                  error={fieldErrors.location}
                  id="location"
                  label="Location"
                  optional
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="startup-profile-control"
                      disabled={isLocked}
                      id="location"
                      maxLength={255}
                      name="location"
                      onChange={handleChange}
                      placeholder="City, country"
                      value={form.location}
                    />
                  )}
                </FormField>

                <FormField
                  error={fieldErrors.website}
                  helpText="Use a complete web address, such as https://example.com."
                  id="website"
                  label="Website"
                  optional
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="startup-profile-control"
                      disabled={isLocked}
                      id="website"
                      maxLength={2048}
                      name="website"
                      onChange={handleChange}
                      placeholder="https://"
                      type="url"
                      value={form.website}
                    />
                  )}
                </FormField>
              </div>
            </div>

            <div className="startup-profile-section">
              <div className="startup-profile-section-heading">
                <h4>Funding context</h4>
                <p>Share your current stage and any available funding details.</p>
              </div>
              <div className="startup-profile-grid">
                <FormField
                  error={fieldErrors.funding_stage}
                  id="funding_stage"
                  label="Funding stage"
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="startup-profile-control"
                      disabled={isLocked}
                      id="funding_stage"
                      maxLength={100}
                      minLength={1}
                      name="funding_stage"
                      onChange={handleChange}
                      placeholder="e.g. Pre-seed"
                      required
                      value={form.funding_stage}
                    />
                  )}
                </FormField>

                <FormField
                  error={fieldErrors.funding_required}
                  helpText="Enter the full amount in INR, with up to two decimal places."
                  id="funding_required"
                  label="Funding required (INR)"
                  optional
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="startup-profile-control"
                      disabled={isLocked}
                      id="funding_required"
                      inputMode="decimal"
                      name="funding_required"
                      onChange={handleChange}
                      placeholder="e.g. 500000"
                      step="any"
                      type="text"
                      value={form.funding_required}
                    />
                  )}
                </FormField>

                <label htmlFor="confirm_funding_required_inr" style={{ display: "block" }}>
                  <input
                    checked={form.confirm_funding_required_inr}
                    disabled={isLocked}
                    id="confirm_funding_required_inr"
                    name="confirm_funding_required_inr"
                    onChange={handleChange}
                    type="checkbox"
                  />{" "}
                  Confirm funding required is in INR
                </label>

                <FormField
                  error={fieldErrors.annual_revenue}
                  helpText="Enter the full amount in INR, with up to two decimal places."
                  id="annual_revenue"
                  label="Annual revenue (INR)"
                  optional
                >
                  {(descriptionIds, invalid) => (
                    <input
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="startup-profile-control"
                      disabled={isLocked}
                      id="annual_revenue"
                      inputMode="decimal"
                      name="annual_revenue"
                      onChange={handleChange}
                      placeholder="e.g. 120000"
                      step="any"
                      type="text"
                      value={form.annual_revenue}
                    />
                  )}
                </FormField>

                <FormField
                  error={fieldErrors.traction_details}
                  id="traction_details"
                  label="Traction details"
                  optional
                  wide
                >
                  {(descriptionIds, invalid) => (
                    <textarea
                      aria-describedby={descriptionIds}
                      aria-invalid={invalid || undefined}
                      className="startup-profile-control startup-profile-control--textarea"
                      disabled={isLocked}
                      id="traction_details"
                      name="traction_details"
                      onChange={handleChange}
                      placeholder="Share relevant milestones or traction details."
                      rows={4}
                      value={form.traction_details}
                    />
                  )}
                </FormField>
              </div>
            </div>

            <section
              aria-labelledby="startup-profile-discoverability-form-title"
              className="investor-profile-discoverability"
            >
              <div className="investor-profile-discoverability-copy">
                <h4 id="startup-profile-discoverability-form-title">
                  Discoverability
                </h4>
                <p id="startup-profile-discoverability-help">
                  When enabled, your startup profile can appear in the investor
                  startup discovery directory. When disabled, your profile
                  remains available to you and you can still discover investors.
                </p>
              </div>
              <div className="investor-profile-discoverability-control">
                <label
                  className="investor-profile-toggle"
                  htmlFor="is_discoverable"
                >
                  <input
                    aria-describedby="startup-profile-discoverability-help"
                    checked={form.is_discoverable}
                    disabled={isLocked}
                    id="is_discoverable"
                    name="is_discoverable"
                    onChange={handleChange}
                    type="checkbox"
                  />
                  <span>Make my startup discoverable to investors</span>
                </label>
                <span
                  className={`investor-profile-visibility investor-profile-visibility--${
                    form.is_discoverable ? "visible" : "hidden"
                  }`}
                >
                  {form.is_discoverable ? "Enabled" : "Disabled"}
                </span>
              </div>
            </section>

            <div className="startup-profile-form-footer">
              <Link
                className="startup-profile-cancel"
                onClick={handleDashboardLink}
                to="/startup"
              >
                Back to Dashboard
              </Link>
              <div className="startup-profile-form-actions">
                {isEditing && (
                  <button
                    className="startup-profile-secondary-action"
                    disabled={isSubmitting}
                    onClick={handleCancelEdit}
                    type="button"
                  >
                    Cancel
                  </button>
                )}
                <button
                  className="startup-dashboard-action startup-profile-submit"
                  disabled={isLocked}
                  type="submit"
                >
                  {isSubmitting
                    ? isEditing
                      ? "Saving changes…"
                      : "Saving profile…"
                    : errorKind === "retryable"
                      ? "Try again"
                      : isEditing
                        ? "Save changes"
                        : "Create startup profile"}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

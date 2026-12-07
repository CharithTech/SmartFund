import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { ApiError, apiRequest } from "../../services/apiClient";
import { formatIndianAmount } from "../../utils/financial";

const investorTypes = ["Angel", "VC", "Corporate VC"];

function isOptionalString(value) {
  return value === null || typeof value === "string";
}

function isOptionalDecimal(value) {
  return (
    value === null ||
    (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value))
  );
}

export function parseStartupProfile(profile) {
  if (
    typeof profile !== "object" ||
    profile === null ||
    Array.isArray(profile) ||
    !Number.isSafeInteger(profile.id) ||
    typeof profile.startup_name !== "string" ||
    typeof profile.description !== "string" ||
    typeof profile.industry !== "string" ||
    !isOptionalString(profile.business_model) ||
    !(profile.founded_year === null || Number.isInteger(profile.founded_year)) ||
    !isOptionalString(profile.location) ||
    typeof profile.funding_stage !== "string" ||
    !isOptionalDecimal(profile.funding_required) ||
    !isOptionalDecimal(profile.annual_revenue) ||
    !isOptionalString(profile.traction_details) ||
    !isOptionalString(profile.website) ||
    typeof profile.is_discoverable !== "boolean" ||
    typeof profile.created_at !== "string" ||
    !Number.isFinite(Date.parse(profile.created_at)) ||
    typeof profile.updated_at !== "string" ||
    !Number.isFinite(Date.parse(profile.updated_at))
  ) {
    throw new Error("The server returned an invalid startup profile.");
  }

  return profile;
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

class InvalidInvestorDirectoryError extends Error {
  constructor() {
    super("SmartFund returned investor data in an unexpected format.");
    this.name = "InvalidInvestorDirectoryError";
  }
}

function isOptionalInvestorText(value) {
  return value === null || value === undefined || typeof value === "string";
}

function parseInvestorProfile(investor) {
  if (
    !isRecord(investor) ||
    !Number.isSafeInteger(investor.id) ||
    investor.id < 1 ||
    typeof investor.investor_name !== "string" ||
    !investor.investor_name.trim() ||
    !investorTypes.includes(investor.investor_type) ||
    !isOptionalInvestorText(investor.preferred_sectors) ||
    !isOptionalInvestorText(investor.preferred_stages) ||
    !isOptionalInvestorText(investor.preferred_geography) ||
    typeof investor.created_at !== "string" ||
    !Number.isFinite(Date.parse(investor.created_at))
  ) {
    throw new InvalidInvestorDirectoryError();
  }

  return investor;
}

function parseInvestorDirectory(payload) {
  if (!Array.isArray(payload)) {
    throw new InvalidInvestorDirectoryError();
  }

  return payload.map(parseInvestorProfile);
}

function sortRecentlyListedInvestors(investors) {
  return [...investors].sort((first, second) => {
    const dateDifference =
      Date.parse(second.created_at) - Date.parse(first.created_at);
    if (dateDifference !== 0) {
      return dateDifference;
    }
    if (first.id === second.id) {
      return 0;
    }
    return second.id > first.id ? 1 : -1;
  });
}

function getErrorMessage(error, resource) {
  if (error instanceof ApiError && error.status === 401) {
    return "Your session could not be verified. Sign in again to continue.";
  }
  if (error instanceof ApiError && error.status === 403) {
    return "Your account is not authorized to view this information.";
  }
  if (error instanceof ApiError && error.status === 0 && error.message) {
    return error.message;
  }
  if (
    error instanceof Error &&
    !(error instanceof ApiError) &&
    error.message
  ) {
    return error.message;
  }
  if (error instanceof ApiError) {
    return `SmartFund could not load ${resource} (HTTP ${error.status}). Please try again.`;
  }
  return `SmartFund could not load ${resource}. Please try again.`;
}

function displayText(value) {
  return typeof value === "string" && value.trim() ? value : "Not provided";
}

function formatAmount(value) {
  return formatIndianAmount(value);
}

function formatDateTime(value) {
  return new Date(value).toLocaleString();
}

function getSafeWebsiteUrl(website) {
  if (!website) {
    return null;
  }

  try {
    const url = new URL(website);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function ProfileValue({ label, value }) {
  return (
    <div className="startup-dashboard-detail">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function ProfileOverview({ profile, showActions = true }) {
  const websiteUrl = getSafeWebsiteUrl(profile.website);

  return (
    <section
      aria-labelledby="startup-profile-overview-title"
      className="startup-dashboard-profile"
    >
      <div className="startup-dashboard-profile-heading">
        <div>
          <p className="eyebrow">YOUR COMPANY PROFILE</p>
          <h3 id="startup-profile-overview-title">
            {displayText(profile.startup_name)}
          </h3>
        </div>
        <span className="startup-dashboard-profile-id">
          PROFILE / {profile.id}
        </span>
      </div>

      <p className="startup-dashboard-description">
        {displayText(profile.description)}
      </p>

      <dl className="startup-dashboard-details">
        <ProfileValue label="Industry" value={displayText(profile.industry)} />
        <ProfileValue
          label="Funding stage"
          value={displayText(profile.funding_stage)}
        />
        <ProfileValue label="Location" value={displayText(profile.location)} />
        <ProfileValue
          label="Business model"
          value={displayText(profile.business_model)}
        />
        <ProfileValue
          label="Founded"
          value={profile.founded_year ?? "Not provided"}
        />
        <ProfileValue
          label="Funding required"
          value={formatIndianAmount(profile.funding_required, {
            currencyVerified: profile.funding_required_currency === "INR",
          })}
        />
        <ProfileValue
          label="Annual revenue"
          value={formatIndianAmount(profile.annual_revenue, {
            currencyVerified: profile.annual_revenue_currency === "INR",
          })}
        />
        <ProfileValue
          label="Website"
          value={
            websiteUrl ? (
              <a href={websiteUrl} rel="noreferrer" target="_blank">
                {profile.website}
              </a>
            ) : (
              displayText(profile.website)
            )
          }
        />
        <ProfileValue
          label="Traction"
          value={displayText(profile.traction_details)}
        />
        <ProfileValue
          label="Profile created"
          value={
            <time dateTime={profile.created_at}>
              {formatDateTime(profile.created_at)}
            </time>
          }
        />
        <ProfileValue
          label="Last updated"
          value={
            <time dateTime={profile.updated_at}>
              {formatDateTime(profile.updated_at)}
            </time>
          }
        />
      </dl>

      <section
        aria-labelledby="startup-profile-discoverability-title"
        className="investor-profile-discoverability investor-profile-discoverability--saved"
      >
        <div className="investor-profile-discoverability-copy">
          <h4 id="startup-profile-discoverability-title">Discoverability</h4>
          <p>
            When enabled, your startup profile can appear in the investor
            startup discovery directory. When disabled, your profile remains
            available to you and you can still discover investors.
          </p>
        </div>
        <span
          className={`investor-profile-visibility investor-profile-visibility--${
            profile.is_discoverable ? "visible" : "hidden"
          }`}
        >
          {profile.is_discoverable ? "Enabled" : "Disabled"}
        </span>
      </section>

      <p className="startup-dashboard-amount-note">
        Financial amounts are shown as provided; the profile does not specify a
        currency.
      </p>

      {showActions && (
        <div className="startup-dashboard-profile-actions">
          <Link className="startup-dashboard-action" to="/startup/profile">
            View / edit profile
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      )}
    </section>
  );
}

function getProfileStatus(profileState) {
  switch (profileState.status) {
    case "success":
      return "On file";
    case "missing":
      return "Not created";
    case "error":
      return "Unavailable";
    default:
      return "Loading";
  }
}

function getDiscoverabilityStatus(profileState) {
  switch (profileState.status) {
    case "success":
      return profileState.profile.is_discoverable ? "Enabled" : "Disabled";
    case "missing":
      return "Not applicable";
    case "error":
      return "Unavailable";
    default:
      return "Loading";
  }
}

function getInvestorCountStatus(investorState) {
  switch (investorState.status) {
    case "success":
      return String(investorState.investors.length);
    case "error":
      return "Unavailable";
    default:
      return "Loading";
  }
}

function getStatusTone(status, kind) {
  if (status === "loading") {
    return "pending";
  }
  if (status === "error") {
    return "error";
  }
  if (status === "missing") {
    return "missing";
  }
  if (kind === "discoverability" && status === "success") {
    return "neutral";
  }
  return "success";
}

function SummaryCard({ label, value, detail, tone }) {
  return (
    <article className="startup-dashboard-overview-summary-card">
      <p className="startup-dashboard-overview-summary-label">{label}</p>
      <p
        className={`startup-dashboard-overview-summary-value startup-dashboard-overview-summary-value--${tone}`}
      >
        {value}
      </p>
      <p className="startup-dashboard-overview-summary-detail">{detail}</p>
    </article>
  );
}

function LoadingInvestors() {
  return (
    <div className="startup-dashboard-overview-feedback" role="status">
      <span aria-hidden="true" className="admin-users-loading-mark" />
      <p>Loading discoverable investor profiles…</p>
    </div>
  );
}

function EmptyInvestors() {
  return (
    <div className="startup-dashboard-overview-empty" role="status">
      <span aria-hidden="true" className="startup-dashboard-empty-mark">
        SF
      </span>
      <h4>No discoverable investor profiles yet</h4>
      <p>
        Investor profiles will appear here when investors choose to be
        discoverable.
      </p>
      <Link
        className="startup-dashboard-overview-inline-link"
        to="/startup/investors"
      >
        Explore investor discovery
        <span aria-hidden="true"> →</span>
      </Link>
    </div>
  );
}

function InvestorPreview({ investor }) {
  return (
    <li className="startup-dashboard-overview-investor-card">
      <article>
        <header className="startup-dashboard-overview-investor-heading">
          <h4>{displayText(investor.investor_name)}</h4>
          <span className="startup-investor-type">
            {investor.investor_type}
          </span>
        </header>
        <dl className="startup-dashboard-overview-investor-details">
          <div>
            <dt>Preferred sectors</dt>
            <dd>{displayText(investor.preferred_sectors)}</dd>
          </div>
          <div>
            <dt>Preferred stages</dt>
            <dd>{displayText(investor.preferred_stages)}</dd>
          </div>
          <div>
            <dt>Preferred geography</dt>
            <dd>{displayText(investor.preferred_geography)}</dd>
          </div>
        </dl>
      </article>
    </li>
  );
}

export default function StartupDashboard() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [investorAttempt, setInvestorAttempt] = useState(0);
  const [profileState, setProfileState] = useState({
    status: "loading",
    userId: null,
  });
  const [investorState, setInvestorState] = useState({
    status: "loading",
    userId: null,
  });

  useEffect(() => {
    let isCurrentRequest = true;

    async function loadProfile() {
      setProfileState({ status: "loading", userId });
      if (!Number.isSafeInteger(userId) || userId < 1) {
        setProfileState({
          status: "error",
          message: "Your SmartFund account could not be verified.",
          userId,
        });
        return;
      }

      try {
        const response = await apiRequest("/api/startups/profile", {
          authenticated: true,
        });
        const profile = parseStartupProfile(response);
        if (isCurrentRequest) {
          setProfileState({ status: "success", profile, userId });
        }
      } catch (error) {
        if (!isCurrentRequest) {
          return;
        }

        if (error instanceof ApiError && error.status === 404) {
          setProfileState({ status: "missing", userId });
          return;
        }

        setProfileState({
          status: "error",
          message: getErrorMessage(error, "your startup profile"),
          userId,
        });
      }
    }

    loadProfile();
    return () => {
      isCurrentRequest = false;
    };
  }, [profileAttempt, userId]);

  useEffect(() => {
    let isCurrentRequest = true;

    async function loadInvestors() {
      setInvestorState({ status: "loading", userId });
      if (!Number.isSafeInteger(userId) || userId < 1) {
        setInvestorState({
          status: "error",
          message: "Your SmartFund account could not be verified.",
          userId,
        });
        return;
      }

      try {
        const response = await apiRequest("/api/startups/investors", {
          authenticated: true,
        });
        const investors = parseInvestorDirectory(response);
        if (isCurrentRequest) {
          setInvestorState({ status: "success", investors, userId });
        }
      } catch (error) {
        if (!isCurrentRequest) {
          return;
        }
        setInvestorState({
          status: "error",
          message: getErrorMessage(error, "investor discovery"),
          userId,
        });
      }
    }

    loadInvestors();
    return () => {
      isCurrentRequest = false;
    };
  }, [investorAttempt, userId]);

  const currentProfileState =
    profileState.userId === userId
      ? profileState
      : { status: "loading", userId };
  const currentInvestorState =
    investorState.userId === userId
      ? investorState
      : { status: "loading", userId };
  const fullName =
    typeof user?.full_name === "string" && user.full_name.trim()
      ? user.full_name.trim()
      : null;
  const welcomeTitle = fullName
    ? `Welcome back, ${fullName}`
    : "Welcome to your startup workspace";
  const profileActionLabel =
    currentProfileState.status === "missing"
      ? "Create your profile"
      : currentProfileState.status === "success"
        ? "Manage your profile"
        : "Open your startup profile";
  const profileTone = getStatusTone(currentProfileState.status, "profile");
  const discoverabilityTone = getStatusTone(
    currentProfileState.status,
    "discoverability",
  );
  const investorTone = getStatusTone(currentInvestorState.status, "count");
  const recentInvestors =
    currentInvestorState.status === "success"
      ? sortRecentlyListedInvestors(currentInvestorState.investors).slice(0, 3)
      : [];

  return (
    <div className="page-view startup-dashboard-overview">
      <section
        aria-labelledby="startup-dashboard-overview-title"
        className="startup-dashboard-welcome"
      >
        <div>
          <p className="eyebrow">STARTUP WORKSPACE / OVERVIEW</p>
          <h2 id="startup-dashboard-overview-title">{welcomeTitle}</h2>
          <p>
            A focused view of your company profile and the investors available
            for discovery.
          </p>
        </div>
      </section>

      <section
        aria-busy={
          currentProfileState.status === "loading" ||
          currentInvestorState.status === "loading"
        }
        aria-label="Startup overview"
        className="startup-dashboard-overview-summary"
      >
        <SummaryCard
          detail={
            currentProfileState.status === "success"
              ? `${currentProfileState.profile.startup_name} · ${currentProfileState.profile.industry}`
              : "Your startup profile"
          }
          label="Startup profile"
          tone={profileTone}
          value={getProfileStatus(currentProfileState)}
        />
        <SummaryCard
          detail="Visibility to investors"
          label="Discoverability"
          tone={discoverabilityTone}
          value={getDiscoverabilityStatus(currentProfileState)}
        />
        <SummaryCard
          detail="Profiles available to discover"
          label="Discoverable investors"
          tone={investorTone}
          value={getInvestorCountStatus(currentInvestorState)}
        />
      </section>

      {currentProfileState.status === "error" && (
        <div className="startup-dashboard-overview-error" role="alert">
          <p>{currentProfileState.message}</p>
          <button
            onClick={() => {
              setProfileState({ status: "loading", userId });
              setProfileAttempt((attempt) => attempt + 1);
            }}
            type="button"
          >
            Retry profile
          </button>
        </div>
      )}

      {currentProfileState.status === "missing" && (
        <section
          aria-labelledby="startup-dashboard-overview-profile-missing-title"
          className="startup-dashboard-overview-profile-missing"
        >
          <div>
            <p className="eyebrow">YOUR NEXT STEP</p>
            <h3 id="startup-dashboard-overview-profile-missing-title">
              Create your startup profile
            </h3>
            <p>
              Add your company information, funding requirements and
              discoverability preference.
            </p>
          </div>
          <Link
            className="startup-dashboard-overview-action"
            to="/startup/profile"
          >
            Create profile
            <span aria-hidden="true">→</span>
          </Link>
        </section>
      )}

      <section
        aria-label="Quick actions"
        className="startup-dashboard-overview-actions"
      >
        <Link
          className="startup-dashboard-overview-action-card"
          to="/startup/profile"
        >
          <span className="startup-dashboard-overview-action-kicker">
            PROFILE
          </span>
          <span className="startup-dashboard-overview-action-title">
            {profileActionLabel}
          </span>
          <span className="startup-dashboard-overview-action-description">
            Manage your company information, funding requirements and
            discoverability.
          </span>
          <span
            aria-hidden="true"
            className="startup-dashboard-overview-action-arrow"
          >
            →
          </span>
        </Link>
        <Link
          className="startup-dashboard-overview-action-card"
          to="/startup/investors"
        >
          <span className="startup-dashboard-overview-action-kicker">
            DISCOVERY
          </span>
          <span className="startup-dashboard-overview-action-title">
            Browse investors
          </span>
          <span className="startup-dashboard-overview-action-description">
            Explore investor profiles that are available for discovery.
          </span>
          <span
            aria-hidden="true"
            className="startup-dashboard-overview-action-arrow"
          >
            →
          </span>
        </Link>
      </section>

      <section
        aria-busy={currentInvestorState.status === "loading"}
        aria-labelledby="startup-dashboard-overview-recent-title"
        className="startup-dashboard-overview-recent"
      >
        <div className="startup-dashboard-overview-section-heading">
          <div>
            <p className="eyebrow">DISCOVERABLE PROFILES</p>
            <h3 id="startup-dashboard-overview-recent-title">
              Recently listed investors
            </h3>
          </div>
          <Link
            className="startup-dashboard-overview-inline-link"
            to="/startup/investors"
          >
            View all investors
            <span aria-hidden="true"> →</span>
          </Link>
        </div>

        {currentInvestorState.status === "loading" && <LoadingInvestors />}
        {currentInvestorState.status === "error" && (
          <div className="startup-dashboard-overview-error" role="alert">
            <p>{currentInvestorState.message}</p>
            <button
              onClick={() => {
                setInvestorState({ status: "loading", userId });
                setInvestorAttempt((attempt) => attempt + 1);
              }}
              type="button"
            >
              Retry investor discovery
            </button>
          </div>
        )}
        {currentInvestorState.status === "success" &&
          currentInvestorState.investors.length === 0 && <EmptyInvestors />}
        {currentInvestorState.status === "success" &&
          currentInvestorState.investors.length > 0 && (
            <ul className="startup-dashboard-overview-investor-grid">
              {recentInvestors.map((investor) => (
                <InvestorPreview investor={investor} key={investor.id} />
              ))}
            </ul>
          )}
      </section>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { ApiError, apiRequest } from "../../services/apiClient";

const investorTypes = ["Angel", "VC", "Corporate VC"];

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateInvestorProfile(profile) {
  if (
    !isRecord(profile) ||
    !Number.isSafeInteger(profile.id) ||
    profile.id < 1 ||
    typeof profile.investor_name !== "string" ||
    !investorTypes.includes(profile.investor_type) ||
    typeof profile.description !== "string" ||
    typeof profile.is_discoverable !== "boolean"
  ) {
    throw new Error("SmartFund returned an invalid investor profile.");
  }

  return profile;
}

function validateStartup(startup) {
  if (
    !isRecord(startup) ||
    !Number.isSafeInteger(startup.id) ||
    startup.id < 1 ||
    typeof startup.startup_name !== "string" ||
    !startup.startup_name.trim() ||
    typeof startup.industry !== "string" ||
    !startup.industry.trim() ||
    typeof startup.funding_stage !== "string" ||
    !startup.funding_stage.trim() ||
    !(
      startup.location === null ||
      startup.location === undefined ||
      typeof startup.location === "string"
    )
  ) {
    throw new Error("SmartFund returned invalid startup discovery data.");
  }

  return startup;
}

function validateStartupDirectory(payload) {
  if (!Array.isArray(payload)) {
    throw new Error("SmartFund returned startup data in an unexpected format.");
  }

  return payload.map(validateStartup);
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
  if (error instanceof Error && !(error instanceof ApiError) && error.message) {
    return error.message;
  }
  if (error instanceof ApiError) {
    return `SmartFund could not load ${resource} (HTTP ${error.status}). Please try again.`;
  }
  return `SmartFund could not load ${resource}. Please try again.`;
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

function getCountStatus(startupState) {
  switch (startupState.status) {
    case "success":
      return String(startupState.startups.length);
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
    <article className="investor-dashboard-summary-card">
      <p className="investor-dashboard-summary-label">{label}</p>
      <p
        className={`investor-dashboard-summary-value investor-dashboard-summary-value--${tone}`}
      >
        {value}
      </p>
      <p className="investor-dashboard-summary-detail">{detail}</p>
    </article>
  );
}

function LoadingStartups() {
  return (
    <div className="investor-dashboard-feedback" role="status">
      <span aria-hidden="true" className="admin-users-loading-mark" />
      <p>Loading discoverable startups…</p>
    </div>
  );
}

function EmptyStartups() {
  return (
    <div className="investor-dashboard-empty" role="status">
      <span aria-hidden="true" className="startup-dashboard-empty-mark">
        SF
      </span>
      <h4>No discoverable startup profiles yet</h4>
      <p>
        Startup profiles will appear here when startups choose to be
        discoverable.
      </p>
      <Link className="investor-dashboard-inline-link" to="/investor/startups">
        Explore startup discovery
        <span aria-hidden="true"> →</span>
      </Link>
    </div>
  );
}

function RecentStartup({ startup }) {
  const location =
    typeof startup.location === "string" && startup.location.trim()
      ? startup.location
      : null;

  return (
    <li className="investor-dashboard-startup-card">
      <article>
        <h4>{startup.startup_name}</h4>
        <p className="investor-dashboard-startup-industry">{startup.industry}</p>
        <dl className="investor-dashboard-startup-details">
          <div>
            <dt>Funding stage</dt>
            <dd>{startup.funding_stage}</dd>
          </div>
          {location && (
            <div>
              <dt>Location</dt>
              <dd>{location}</dd>
            </div>
          )}
        </dl>
      </article>
    </li>
  );
}

export default function InvestorDashboard() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [startupAttempt, setStartupAttempt] = useState(0);
  const [profileState, setProfileState] = useState({
    status: "loading",
    userId: null,
  });
  const [startupState, setStartupState] = useState({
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
        const response = await apiRequest("/api/investors/profile", {
          authenticated: true,
        });
        const profile = validateInvestorProfile(response);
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
          message: getErrorMessage(error, "your investor profile"),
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

    async function loadStartups() {
      setStartupState({ status: "loading", userId });
      if (!Number.isSafeInteger(userId) || userId < 1) {
        setStartupState({
          status: "error",
          message: "Your SmartFund account could not be verified.",
          userId,
        });
        return;
      }

      try {
        const response = await apiRequest("/api/investors/startups", {
          authenticated: true,
        });
        const startups = validateStartupDirectory(response);
        if (isCurrentRequest) {
          setStartupState({ status: "success", startups, userId });
        }
      } catch (error) {
        if (!isCurrentRequest) {
          return;
        }
        setStartupState({
          status: "error",
          message: getErrorMessage(error, "startup discovery"),
          userId,
        });
      }
    }

    loadStartups();
    return () => {
      isCurrentRequest = false;
    };
  }, [startupAttempt, userId]);

  const currentProfileState =
    profileState.userId === userId
      ? profileState
      : { status: "loading", userId };
  const currentStartupState =
    startupState.userId === userId
      ? startupState
      : { status: "loading", userId };
  const fullName =
    typeof user?.full_name === "string" && user.full_name.trim()
      ? user.full_name.trim()
      : null;
  const welcomeTitle = fullName
    ? `Welcome back, ${fullName}`
    : "Welcome to your investor workspace";
  const profileActionLabel =
    currentProfileState.status === "missing"
      ? "Create your investor profile"
      : currentProfileState.status === "success"
        ? "Manage your investor profile"
        : "Open your investor profile";
  const profileTone = getStatusTone(currentProfileState.status, "profile");
  const discoverabilityTone = getStatusTone(
    currentProfileState.status,
    "discoverability",
  );
  const startupTone = getStatusTone(currentStartupState.status, "count");
  const recentStartups =
    currentStartupState.status === "success"
      ? currentStartupState.startups.slice(0, 3)
      : [];

  function retryProfile() {
    setProfileState({ status: "loading", userId });
    setProfileAttempt((attempt) => attempt + 1);
  }

  function retryStartups() {
    setStartupState({ status: "loading", userId });
    setStartupAttempt((attempt) => attempt + 1);
  }

  return (
    <div className="page-view investor-dashboard">
      <section
        aria-labelledby="investor-dashboard-title"
        className="startup-dashboard-welcome"
      >
        <div>
          <p className="eyebrow">INVESTOR WORKSPACE / OVERVIEW</p>
          <h2 id="investor-dashboard-title">{welcomeTitle}</h2>
          <p>
            A focused view of your investment profile and the startups
            available for discovery.
          </p>
        </div>
      </section>

      <section
        aria-busy={
          currentProfileState.status === "loading" ||
          currentStartupState.status === "loading"
        }
        aria-label="Investor overview"
        className="investor-dashboard-summary"
      >
        <SummaryCard
          detail={
            currentProfileState.status === "success"
              ? currentProfileState.profile.investor_type
              : "Your investor profile"
          }
          label="Investor profile"
          tone={profileTone}
          value={getProfileStatus(currentProfileState)}
        />
        <SummaryCard
          detail="Visibility to startups"
          label="Discoverability"
          tone={discoverabilityTone}
          value={getDiscoverabilityStatus(currentProfileState)}
        />
        <SummaryCard
          detail="Profiles available to discover"
          label="Discoverable startups"
          tone={startupTone}
          value={getCountStatus(currentStartupState)}
        />
      </section>

      {currentProfileState.status === "error" && (
        <div className="investor-dashboard-error" role="alert">
          <p>{currentProfileState.message}</p>
          <button onClick={retryProfile} type="button">
            Retry profile
          </button>
        </div>
      )}

      {currentProfileState.status === "missing" && (
        <section
          aria-labelledby="investor-dashboard-profile-missing-title"
          className="investor-dashboard-profile-missing"
        >
          <div>
            <p className="eyebrow">YOUR NEXT STEP</p>
            <h3 id="investor-dashboard-profile-missing-title">
              Create your investor profile
            </h3>
            <p>
              Share your investment focus and choose whether startups can
              discover your profile.
            </p>
          </div>
          <Link className="investor-dashboard-action" to="/investor/profile">
            Create profile
            <span aria-hidden="true">→</span>
          </Link>
        </section>
      )}

      <section
        aria-label="Quick actions"
        className="investor-dashboard-actions"
      >
        <Link className="investor-dashboard-action-card" to="/investor/profile">
          <span className="investor-dashboard-action-kicker">PROFILE</span>
          <span className="investor-dashboard-action-title">
            {profileActionLabel}
          </span>
          <span aria-hidden="true" className="investor-dashboard-action-arrow">
            →
          </span>
        </Link>
        <Link className="investor-dashboard-action-card" to="/investor/startups">
          <span className="investor-dashboard-action-kicker">DISCOVERY</span>
          <span className="investor-dashboard-action-title">
            Explore startups
          </span>
          <span aria-hidden="true" className="investor-dashboard-action-arrow">
            →
          </span>
        </Link>
      </section>

      <section
        aria-busy={currentStartupState.status === "loading"}
        aria-labelledby="investor-dashboard-recent-title"
        className="investor-dashboard-recent"
      >
        <div className="investor-dashboard-section-heading">
          <div>
            <p className="eyebrow">DISCOVERABLE PROFILES</p>
            <h3 id="investor-dashboard-recent-title">
              Recently listed startups
            </h3>
          </div>
          <Link
            className="investor-dashboard-inline-link"
            to="/investor/startups"
          >
            View all startups
            <span aria-hidden="true"> →</span>
          </Link>
        </div>

        {currentStartupState.status === "loading" && <LoadingStartups />}
        {currentStartupState.status === "error" && (
          <div className="investor-dashboard-error" role="alert">
            <p>{currentStartupState.message}</p>
            <button onClick={retryStartups} type="button">
              Retry startup discovery
            </button>
          </div>
        )}
        {currentStartupState.status === "success" &&
          currentStartupState.startups.length === 0 && <EmptyStartups />}
        {currentStartupState.status === "success" &&
          currentStartupState.startups.length > 0 && (
            <ul className="investor-dashboard-startup-grid">
              {recentStartups.map((startup) => (
                <RecentStartup key={startup.id} startup={startup} />
              ))}
            </ul>
          )}
      </section>
    </div>
  );
}

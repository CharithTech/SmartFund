import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { ApiError, apiRequest } from "../../services/apiClient";

const statisticGroups = [
  {
    key: "accounts",
    title: "Platform accounts",
    metrics: [
      {
        key: "total_users",
        label: "Total users",
        description: "All registered accounts, including admins and inactive accounts.",
        tone: "accent",
      },
      {
        key: "total_startup_users",
        label: "Startup users",
        description: "Registered startup-role accounts, active and inactive.",
      },
      {
        key: "total_investor_users",
        label: "Investor users",
        description: "Registered investor-role accounts, active and inactive.",
      },
    ],
  },
  {
    key: "profiles",
    title: "Profiles",
    metrics: [
      {
        key: "total_startup_profiles",
        label: "Startup profiles",
        description: "Created startup profile records, not user accounts.",
      },
      {
        key: "total_investor_profiles",
        label: "Investor profiles",
        description: "Created investor profile records, not user accounts.",
      },
    ],
  },
  {
    key: "status",
    title: "Account status",
    metrics: [
      {
        key: "active_users",
        label: "Active users",
        description: "Currently active accounts across all roles.",
        tone: "active",
      },
      {
        key: "inactive_users",
        label: "Inactive users",
        description: "Currently inactive accounts across all roles.",
        tone: "inactive",
      },
    ],
  },
];

const statisticDefinitions = statisticGroups.flatMap((group) => group.metrics);

function parseStatistics(payload) {
  if (
    typeof payload !== "object" ||
    payload === null ||
    Array.isArray(payload)
  ) {
    throw new Error("The server returned invalid dashboard statistics.");
  }

  return Object.fromEntries(
    statisticDefinitions.map(({ key }) => {
      const value = payload[key];
      if (!Number.isSafeInteger(value) || value < 0) {
        throw new Error(
          "The server returned incomplete or invalid dashboard statistics.",
        );
      }
      return [key, value];
    }),
  );
}

function getErrorMessage(error) {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return "Your session could not be verified. Sign in again to continue.";
    }
    if (error.status === 403) {
      return "Your account is not authorized to view admin statistics.";
    }
    if (error.status === 0) {
      if (error.message.includes("VITE_API_BASE_URL")) {
        return "Dashboard statistics are unavailable because the API is not configured.";
      }
      return "Unable to reach SmartFund. Check your network connection and try again.";
    }
    if (error.status >= 200 && error.status < 300) {
      return "SmartFund returned an invalid response. Please try again.";
    }
    return `SmartFund could not load platform statistics (HTTP ${error.status}). Please try again.`;
  }

  if (
    error instanceof Error &&
    (error.message === "The server returned invalid dashboard statistics." ||
      error.message ===
        "The server returned incomplete or invalid dashboard statistics.")
  ) {
    return error.message;
  }

  return "Unable to load platform statistics. Please try again.";
}

function MetricCard({ metric, statistics }) {
  return (
    <article
      className={`admin-dashboard-metric-card${
        metric.tone ? ` admin-dashboard-metric-card--${metric.tone}` : ""
      }`}
    >
      <p className="admin-dashboard-metric-label">{metric.label}</p>
      <p className="admin-dashboard-metric-value">
        {statistics[metric.key].toLocaleString()}
      </p>
      <p className="admin-dashboard-metric-description">
        {metric.description}
      </p>
    </article>
  );
}

function LoadingMetricCard() {
  return (
    <div
      aria-hidden="true"
      className="admin-dashboard-metric-card admin-dashboard-metric-card--loading"
    >
      <span />
      <span />
      <span />
    </div>
  );
}

function MetricGroup({ group, statistics, loading }) {
  return (
    <section
      aria-labelledby={`admin-dashboard-group-${group.key}-title`}
      className={`admin-dashboard-metric-group admin-dashboard-metric-group--${group.key}`}
    >
      <h4 id={`admin-dashboard-group-${group.key}-title`}>{group.title}</h4>
      <div className="admin-dashboard-metric-grid">
        {group.metrics.map((metric) =>
          loading ? (
            <LoadingMetricCard key={metric.key} />
          ) : (
            <MetricCard
              key={metric.key}
              metric={metric}
              statistics={statistics}
            />
          ),
        )}
      </div>
    </section>
  );
}

function MetricGroups({ statistics, loading }) {
  return (
    <div className="admin-dashboard-metric-groups">
      <MetricGroup
        group={statisticGroups[0]}
        loading={loading}
        statistics={statistics}
      />
      <div className="admin-dashboard-secondary-groups">
        {statisticGroups.slice(1).map((group) => (
          <MetricGroup
            group={group}
            key={group.key}
            loading={loading}
            statistics={statistics}
          />
        ))}
      </div>
    </div>
  );
}

function LoadingStatistics() {
  return (
    <>
      <MetricGroups loading statistics={{}} />
      <p className="admin-dashboard-loading-message" role="status">
        Loading platform statistics…
      </p>
    </>
  );
}

const quickActions = [
  {
    kicker: "ACCOUNTS",
    title: "Manage users",
    description: "Review registered accounts and manage account access.",
    label: "View users",
    to: "/admin/users",
  },
  {
    kicker: "STARTUP PROFILES",
    title: "Startup records",
    description: "Review created startup profiles and business information.",
    label: "View startups",
    to: "/admin/startups",
  },
  {
    kicker: "INVESTOR PROFILES",
    title: "Investor records",
    description:
      "Review created investor profiles and investment preferences.",
    label: "View investors",
    to: "/admin/investors",
  },
];

function QuickActions() {
  return (
    <section
      aria-labelledby="admin-dashboard-actions-title"
      className="admin-dashboard-actions-section"
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow">MANAGE THE PLATFORM</p>
          <h3 id="admin-dashboard-actions-title">Management tools</h3>
        </div>
      </div>
      <div className="admin-dashboard-actions">
        {quickActions.map((action) => (
          <Link
            className="admin-dashboard-action-card"
            key={action.to}
            to={action.to}
          >
            <span className="admin-dashboard-action-kicker">
              {action.kicker}
            </span>
            <span className="admin-dashboard-action-title">
              {action.title}
            </span>
            <span className="admin-dashboard-action-description">
              {action.description}
            </span>
            <span className="admin-dashboard-action-label">
              {action.label}
            </span>
            <span
              aria-hidden="true"
              className="admin-dashboard-action-arrow"
            >
              →
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [requestAttempt, setRequestAttempt] = useState(0);
  const [statisticsState, setStatisticsState] = useState({
    status: "loading",
    userId: null,
  });

  useEffect(() => {
    let isCurrentRequest = true;

    async function loadStatistics() {
      setStatisticsState({ status: "loading", userId });
      if (!Number.isSafeInteger(userId) || userId < 1) {
        if (isCurrentRequest) {
          setStatisticsState({
            status: "error",
            message: "Your SmartFund account could not be verified.",
            userId,
          });
        }
        return;
      }

      try {
        const response = await apiRequest("/api/admin/dashboard/stats", {
          authenticated: true,
        });
        const statistics = parseStatistics(response);
        if (isCurrentRequest) {
          setStatisticsState({ status: "success", statistics, userId });
        }
      } catch (error) {
        if (isCurrentRequest) {
          setStatisticsState({
            status: "error",
            message: getErrorMessage(error),
            userId,
          });
        }
      }
    }

    loadStatistics();
    return () => {
      isCurrentRequest = false;
    };
  }, [requestAttempt, userId]);

  const currentStatisticsState =
    statisticsState.userId === userId
      ? statisticsState
      : { status: "loading", userId };
  const fullName =
    typeof user?.full_name === "string" && user.full_name.trim()
      ? user.full_name.trim()
      : null;
  const welcomeTitle = fullName
    ? `Welcome back, ${fullName}`
    : "Welcome to your admin workspace";

  function handleRetry() {
    setStatisticsState({ status: "loading", userId });
    setRequestAttempt((attempt) => attempt + 1);
  }

  return (
    <div className="page-view admin-dashboard">
      <section
        aria-labelledby="admin-dashboard-title"
        className="admin-dashboard-welcome"
      >
        <div>
          <p className="eyebrow">ADMIN WORKSPACE / OVERVIEW</p>
          <h2 id="admin-dashboard-title">{welcomeTitle}</h2>
          <p>
            Monitor SmartFund accounts, profiles and current access status from
            one place.
          </p>
        </div>
      </section>

      <section
        aria-busy={currentStatisticsState.status === "loading"}
        aria-labelledby="admin-dashboard-statistics-title"
        className="admin-dashboard-statistics"
      >
        <div className="section-heading">
          <div>
            <p className="eyebrow">PLATFORM SNAPSHOT</p>
            <h3 id="admin-dashboard-statistics-title">
              Accounts and profiles
            </h3>
          </div>
          {currentStatisticsState.status === "success" && (
            <span className="section-heading-note">Current totals</span>
          )}
        </div>

        {currentStatisticsState.status === "loading" && <LoadingStatistics />}
        {currentStatisticsState.status === "error" && (
          <div className="admin-dashboard-error" role="alert">
            <p>{currentStatisticsState.message}</p>
            <button onClick={handleRetry} type="button">
              Retry
            </button>
          </div>
        )}
        {currentStatisticsState.status === "success" && (
          <MetricGroups
            loading={false}
            statistics={currentStatisticsState.statistics}
          />
        )}
      </section>

      <QuickActions />
    </div>
  );
}

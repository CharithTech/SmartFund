import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError, apiRequest } from "../../services/apiClient";
import { formatIndianAmount } from "../../utils/financial";

const amountPattern = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;

class InvalidStartupDirectoryError extends Error {
  constructor() {
    super("SmartFund returned startup data in an unexpected format.");
    this.name = "InvalidStartupDirectoryError";
  }
}

function isOptionalString(value) {
  return value === undefined || value === null || typeof value === "string";
}

function isOptionalAmount(value) {
  if (value === undefined || value === null) {
    return true;
  }
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  return typeof value === "string" && amountPattern.test(value);
}

function parseStartupProfile(profile) {
  if (
    typeof profile !== "object" ||
    profile === null ||
    Array.isArray(profile) ||
    !Number.isSafeInteger(profile.id) ||
    profile.id < 1 ||
    typeof profile.startup_name !== "string" ||
    typeof profile.description !== "string" ||
    typeof profile.industry !== "string" ||
    !isOptionalString(profile.business_model) ||
    !(
      profile.founded_year === undefined ||
      profile.founded_year === null ||
      Number.isInteger(profile.founded_year)
    ) ||
    !isOptionalString(profile.location) ||
    typeof profile.funding_stage !== "string" ||
    !isOptionalAmount(profile.funding_required) ||
    !isOptionalAmount(profile.annual_revenue) ||
    !isOptionalString(profile.traction_details) ||
    !isOptionalString(profile.website) ||
    typeof profile.created_at !== "string" ||
    !Number.isFinite(Date.parse(profile.created_at)) ||
    typeof profile.updated_at !== "string" ||
    !Number.isFinite(Date.parse(profile.updated_at))
  ) {
    throw new InvalidStartupDirectoryError();
  }

  return profile;
}

function parseStartupDirectory(payload) {
  if (!Array.isArray(payload)) {
    throw new InvalidStartupDirectoryError();
  }

  return payload.map(parseStartupProfile);
}

function getErrorMessage(error) {
  if (error instanceof InvalidStartupDirectoryError) {
    return error.message;
  }
  if (error instanceof ApiError && error.status === 401) {
    return "Your session could not be verified. Sign in again to continue.";
  }
  if (error instanceof ApiError && error.status === 403) {
    return "Your account is not authorized to view startup profiles.";
  }
  if (error instanceof ApiError && error.status === 0 && error.message) {
    return error.message;
  }
  return "SmartFund could not load the startup directory. Please try again.";
}

function displayText(value) {
  return typeof value === "string" && value.trim()
    ? value
    : "Not specified";
}

function formatAmount(value) {
  return formatIndianAmount(value);
}

function getSafeWebsiteUrl(website) {
  if (typeof website !== "string" || !website.trim()) {
    return null;
  }

  try {
    const url = new URL(website.trim());
    return ["http:", "https:"].includes(url.protocol) && url.hostname
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function StartupDetail({ label, value, wide = false }) {
  return (
    <div
      className={`investor-startup-detail${wide ? " investor-startup-detail--wide" : ""}`}
    >
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function StartupCard({ startup, onViewDetails }) {
  return (
    <article className="investor-startup-card">
      <header className="investor-startup-card-heading">
        <h3>{displayText(startup.startup_name)}</h3>
        <span className="investor-startup-industry">
          {displayText(startup.industry)}
        </span>
      </header>

      <p className="investor-startup-description">
        {displayText(startup.description)}
      </p>

      <dl className="investor-startup-details">
        <StartupDetail label="Location" value={displayText(startup.location)} />
        <StartupDetail
          label="Funding stage"
          value={displayText(startup.funding_stage)}
        />
        <StartupDetail
          label="Funding required (currency unverified)"
          value={formatAmount(startup.funding_required)}
        />
      </dl>
      <div className="investor-startup-card-actions">
        <button
          aria-label={`View details for ${displayText(startup.startup_name)}`}
          onClick={onViewDetails}
          type="button"
        >
          View Details
        </button>
      </div>
    </article>
  );
}

function LoadingStartups() {
  return (
    <div className="investor-startups-feedback" role="status">
      <span aria-hidden="true" className="admin-users-loading-mark" />
      <p>Loading discoverable startup profiles…</p>
    </div>
  );
}

function EmptyStartups({ hasSearch, onClearSearch }) {
  return (
    <section className="investor-startups-empty">
      <span aria-hidden="true" className="startup-dashboard-empty-mark">
        SF
      </span>
      <h3>
        {hasSearch
          ? "No startups match your search"
          : "No discoverable startup profiles yet"}
      </h3>
      <p>
        {hasSearch
          ? "Try a different startup name, description, industry, business model, location, or funding stage."
          : "Startup profiles will appear here when startups choose to be discoverable."}
      </p>
      {hasSearch && (
        <button
          className="investor-startups-clear-search"
          onClick={onClearSearch}
          type="button"
        >
          Clear search
        </button>
      )}
    </section>
  );
}

export default function InvestorStartups() {
  const [requestAttempt, setRequestAttempt] = useState(0);
  const [directoryState, setDirectoryState] = useState({ status: "loading" });
  const [search, setSearch] = useState("");
  const [selectedStartup, setSelectedStartup] = useState(null);
  const [connectionMessage, setConnectionMessage] = useState("");
  const [connectionStatus, setConnectionStatus] = useState("idle");
  const [connectionFeedback, setConnectionFeedback] = useState("");
  const dialogRef = useRef(null);
  const requestPromiseRef = useRef(null);

  useEffect(() => {
    let isCurrentRequest = true;

    async function loadStartups() {
      setDirectoryState({ status: "loading" });
      try {
        if (!requestPromiseRef.current) {
          requestPromiseRef.current = apiRequest("/api/investors/startups", {
            authenticated: true,
          }).then(parseStartupDirectory);
        }

        const startups = await requestPromiseRef.current;
        if (isCurrentRequest) {
          setDirectoryState({ status: "success", startups });
        }
      } catch (error) {
        if (!isCurrentRequest) {
          return;
        }

        setDirectoryState({
          status: "error",
          message: getErrorMessage(error),
        });
      }
    }

    loadStartups();
    return () => {
      isCurrentRequest = false;
    };
  }, [requestAttempt]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (selectedStartup && dialog && !dialog.open) {
      dialog.showModal();
    }
    if (selectedStartup) {
      setConnectionMessage("");
      setConnectionStatus("idle");
      setConnectionFeedback("");
    }
  }, [selectedStartup]);

  const filteredStartups = useMemo(() => {
    if (directoryState.status !== "success") {
      return [];
    }

    const query = search.trim().toLocaleLowerCase();
    if (!query) {
      return directoryState.startups;
    }

    return directoryState.startups.filter((startup) =>
      [
        startup.startup_name,
        startup.description,
        startup.industry,
        startup.business_model,
        startup.location,
        startup.funding_stage,
      ].some((field) =>
        String(field ?? "")
          .toLocaleLowerCase()
          .includes(query),
      ),
    );
  }, [directoryState, search]);

  function handleRetry() {
    requestPromiseRef.current = null;
    setDirectoryState({ status: "loading" });
    setRequestAttempt((attempt) => attempt + 1);
  }

  async function sendConnectionRequest() {
    if (!selectedStartup || connectionStatus === "loading") return;
    setConnectionStatus("loading");
    setConnectionFeedback("");
    try {
      await apiRequest("/api/connections", {
        method: "POST",
        authenticated: true,
        body: {
          candidate_id: selectedStartup.id,
          candidate_role: "startup",
          request_message: connectionMessage.trim() || null,
        },
      });
      setConnectionStatus("success");
      setConnectionFeedback("Connection request sent.");
    } catch (error) {
      setConnectionStatus("error");
      setConnectionFeedback(error?.message || "Connection request could not be sent.");
    }
  }

  function handleDialogClick(event) {
    const dialog = event.currentTarget;
    const bounds = dialog.getBoundingClientRect();
    const clickedOutsideDialog =
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom;

    if (clickedOutsideDialog) {
      dialog.close();
    }
  }

  const selectedWebsiteUrl = selectedStartup
    ? getSafeWebsiteUrl(selectedStartup.website)
    : null;

  return (
    <div className="page-view investor-startups">
      <section
        aria-labelledby="investor-startups-title"
        className="startup-dashboard-welcome"
      >
        <div>
          <p className="eyebrow">INVESTOR WORKSPACE / DISCOVERY</p>
          <h2 id="investor-startups-title">Startup Directory</h2>
          <p>
            Explore discoverable startups and the context behind their funding
            needs.
          </p>
        </div>
        <span className="startup-dashboard-status startup-dashboard-status--success">
          <span aria-hidden="true" />
          Startup discovery
        </span>
      </section>

      <section
        aria-busy={directoryState.status === "loading"}
        aria-labelledby="investor-startups-list-title"
        className="investor-startups-section"
      >
        <div className="section-heading">
          <div>
            <p className="eyebrow">DISCOVERABLE PROFILES</p>
            <h3 id="investor-startups-list-title">Startup profiles</h3>
          </div>
          {directoryState.status === "success" &&
            directoryState.startups.length > 0 && (
              <span className="section-heading-note">
                Showing {filteredStartups.length} of{" "}
                {directoryState.startups.length}{" "}
                {directoryState.startups.length === 1 ? "startup" : "startups"}
              </span>
            )}
        </div>

        {directoryState.status === "success" && (
          <>
            <div className="investor-startups-search">
              <label htmlFor="investor-startup-search">
                Search startup profiles
              </label>
              <input
                autoComplete="off"
                id="investor-startup-search"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, description, industry, model, location, or stage"
                type="search"
                value={search}
              />
            </div>

            {directoryState.startups.length === 0 ? (
              <EmptyStartups hasSearch={false} />
            ) : filteredStartups.length === 0 ? (
              <EmptyStartups
                hasSearch
                onClearSearch={() => setSearch("")}
              />
            ) : (
              <div className="investor-startups-grid">
                {filteredStartups.map((startup) => (
                  <StartupCard
                    key={startup.id}
                    onViewDetails={() => setSelectedStartup(startup)}
                    startup={startup}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {directoryState.status === "loading" && <LoadingStartups />}
        {directoryState.status === "error" && (
          <div className="investor-startups-error" role="alert">
            <p>{directoryState.message}</p>
            <button onClick={handleRetry} type="button">
              Retry
            </button>
          </div>
        )}
      </section>

      {selectedStartup && (
        <dialog
          aria-describedby="investor-startup-dialog-description"
          aria-labelledby="investor-startup-dialog-title"
          aria-modal="true"
          className="investor-startup-dialog"
          onClick={handleDialogClick}
          onClose={() => setSelectedStartup(null)}
          ref={dialogRef}
        >
          <div className="investor-startup-dialog-content">
            <header className="investor-startup-dialog-heading">
              <div>
                <p className="eyebrow">STARTUP PROFILE</p>
                <h2 id="investor-startup-dialog-title">
                  {displayText(selectedStartup.startup_name)}
                </h2>
                <span className="investor-startup-industry">
                  {displayText(selectedStartup.industry)}
                </span>
              </div>
              <button
                autoFocus
                aria-label="Close startup profile"
                className="investor-startup-dialog-close"
                onClick={() => dialogRef.current?.close()}
                type="button"
              >
                <span aria-hidden="true">×</span>
                Close
              </button>
            </header>

            <section
              aria-labelledby="investor-startup-dialog-description-title"
              className="investor-startup-dialog-description"
            >
              <h3 id="investor-startup-dialog-description-title">About</h3>
              <p id="investor-startup-dialog-description">
                {displayText(selectedStartup.description)}
              </p>
            </section>

            <dl className="investor-startup-details investor-startup-dialog-details">
              <StartupDetail
                label="Business model"
                value={displayText(selectedStartup.business_model)}
              />
              <StartupDetail
                label="Founded"
                value={selectedStartup.founded_year ?? "Not specified"}
              />
              <StartupDetail
                label="Location"
                value={displayText(selectedStartup.location)}
              />
              <StartupDetail
                label="Funding stage"
                value={displayText(selectedStartup.funding_stage)}
              />
              <StartupDetail
                label="Funding required (currency unverified)"
                value={formatAmount(selectedStartup.funding_required)}
              />
              <StartupDetail
                label="Annual revenue (currency unverified)"
                value={formatAmount(selectedStartup.annual_revenue)}
              />
              <StartupDetail
                label="Traction details"
                value={displayText(selectedStartup.traction_details)}
                wide
              />
              <StartupDetail
                label="Website"
                value={
                  selectedWebsiteUrl ? (
                    <a
                      href={selectedWebsiteUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {selectedWebsiteUrl}
                    </a>
                  ) : (
                    "Not specified"
                  )
                }
                wide
              />
            </dl>
            <section className="directory-connect-section">
              <h3>Send a connection request</h3>
              <p>Limited public profile information may be shared with the recipient.</p>
              <label>
                Optional introductory message
                <textarea
                  maxLength={500}
                  onChange={(event) => setConnectionMessage(event.target.value)}
                  value={connectionMessage}
                />
              </label>
              {connectionFeedback && <p role="status">{connectionFeedback}</p>}
              <button
                disabled={connectionStatus === "loading" || connectionStatus === "success"}
                onClick={sendConnectionRequest}
                type="button"
              >
                {connectionStatus === "loading"
                  ? "Sending…"
                  : connectionStatus === "success"
                    ? "Request sent"
                    : "Send request"}
              </button>
            </section>
          </div>
        </dialog>
      )}
    </div>
  );
}

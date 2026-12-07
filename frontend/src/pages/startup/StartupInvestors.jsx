import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError, apiRequest } from "../../services/apiClient";
import { formatIndianAmount } from "../../utils/financial";

const investorTypes = ["Angel", "VC", "Corporate VC"];
const amountPattern = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;

class InvalidInvestorDirectoryError extends Error {
  constructor() {
    super("SmartFund returned investor data in an unexpected format.");
    this.name = "InvalidInvestorDirectoryError";
  }
}

function isOptionalString(value) {
  return value === null || typeof value === "string";
}

function isOptionalAmount(value) {
  if (value === null) {
    return true;
  }
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  return typeof value === "string" && amountPattern.test(value);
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
    !isOptionalString(profile.preferred_sectors) ||
    !isOptionalString(profile.preferred_stages) ||
    !isOptionalAmount(profile.min_investment) ||
    !isOptionalAmount(profile.max_investment) ||
    !isOptionalString(profile.preferred_geography) ||
    !isOptionalString(profile.portfolio_companies) ||
    !isOptionalString(profile.website) ||
    typeof profile.created_at !== "string" ||
    !Number.isFinite(Date.parse(profile.created_at)) ||
    typeof profile.updated_at !== "string" ||
    !Number.isFinite(Date.parse(profile.updated_at))
  ) {
    throw new InvalidInvestorDirectoryError();
  }

  return profile;
}

function parseInvestorDirectory(payload) {
  if (!Array.isArray(payload)) {
    throw new InvalidInvestorDirectoryError();
  }

  return payload.map(parseInvestorProfile);
}

function getErrorMessage(error) {
  if (error instanceof ApiError && error.status === 401) {
    return "Your session could not be verified. Sign in again to continue.";
  }
  if (error instanceof ApiError && error.status === 403) {
    return "Your account is not authorized to view investor profiles.";
  }
  if (
    error instanceof ApiError &&
    error.message.startsWith("Unable to reach SmartFund.")
  ) {
    return error.message;
  }
  return "SmartFund could not load the investor directory. Please try again.";
}

function displayText(value) {
  return typeof value === "string" && value.trim() ? value : "Not specified";
}

function formatAmount(value) {
  return value === null ? null : formatIndianAmount(value);
}

function formatInvestmentRange(minimum, maximum) {
  const formattedMinimum = formatAmount(minimum);
  const formattedMaximum = formatAmount(maximum);

  if (formattedMinimum !== null && formattedMaximum !== null) {
    return `${formattedMinimum} – ${formattedMaximum}`;
  }
  if (formattedMinimum !== null) {
    return `From ${formattedMinimum}`;
  }
  if (formattedMaximum !== null) {
    return `Up to ${formattedMaximum}`;
  }
  return "Not specified";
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

function InvestorDetail({ label, value, wide = false }) {
  return (
    <div
      className={`startup-investor-detail${wide ? " startup-investor-detail--wide" : ""}`}
    >
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function InvestorCard({ investor, onViewDetails }) {
  const websiteUrl = getSafeWebsiteUrl(investor.website);
  const hasPortfolio =
    typeof investor.portfolio_companies === "string" &&
    investor.portfolio_companies.trim().length > 0;

  return (
    <article className="startup-investor-card">
      <header className="startup-investor-card-heading">
        <h3>{displayText(investor.investor_name)}</h3>
        <span className="startup-investor-type">{investor.investor_type}</span>
      </header>

      <p className="startup-investor-description">
        {displayText(investor.description)}
      </p>

      <dl className="startup-investor-details">
        <InvestorDetail
          label="Preferred sectors"
          value={displayText(investor.preferred_sectors)}
        />
        <InvestorDetail
          label="Preferred stages"
          value={displayText(investor.preferred_stages)}
        />
        <InvestorDetail
          label="Investment range"
          value={formatInvestmentRange(
            investor.min_investment,
            investor.max_investment,
          )}
        />
        <InvestorDetail
          label="Preferred geography"
          value={displayText(investor.preferred_geography)}
        />
        {hasPortfolio && (
          <InvestorDetail
            label="Portfolio companies"
            value={investor.portfolio_companies}
            wide
          />
        )}
      </dl>

      <div className="startup-investor-card-actions">
        <button onClick={onViewDetails} type="button">
          View Details
        </button>
        {websiteUrl && (
          <a
            className="startup-investor-website"
            href={websiteUrl}
            rel="noopener noreferrer"
            target="_blank"
          >
            Visit Website
            <span aria-hidden="true">↗</span>
          </a>
        )}
      </div>
    </article>
  );
}

function LoadingInvestors() {
  return (
    <div className="startup-investors-feedback" role="status">
      <span aria-hidden="true" className="admin-users-loading-mark" />
      <p>Loading discoverable investor profiles…</p>
    </div>
  );
}

function EmptyInvestors({ hasSearch, onClearSearch }) {
  return (
    <section className="startup-investors-empty">
      <span aria-hidden="true" className="startup-dashboard-empty-mark">
        SF
      </span>
      <h3>
        {hasSearch
          ? "No investors match your search"
          : "No discoverable investor profiles yet"}
      </h3>
      <p>
        {hasSearch
          ? "Try a different name, investor type, sector, stage, or geography."
          : "Investor profiles will appear here when investors choose to be discoverable."}
      </p>
      {hasSearch && (
        <button
          className="startup-investors-clear-search"
          onClick={onClearSearch}
          type="button"
        >
          Clear search
        </button>
      )}
    </section>
  );
}

export default function StartupInvestors() {
  const [requestAttempt, setRequestAttempt] = useState(0);
  const [investorsState, setInvestorsState] = useState({ status: "loading" });
  const [search, setSearch] = useState("");
  const [selectedInvestor, setSelectedInvestor] = useState(null);
  const [connectionMessage, setConnectionMessage] = useState("");
  const [connectionStatus, setConnectionStatus] = useState("idle");
  const [connectionFeedback, setConnectionFeedback] = useState("");
  const investorDialogRef = useRef(null);
  const selectedWebsiteUrl = selectedInvestor
    ? getSafeWebsiteUrl(selectedInvestor.website)
    : null;

  useEffect(() => {
    const dialog = investorDialogRef.current;
    if (selectedInvestor && dialog && !dialog.open) {
      dialog.showModal();
    }
    if (selectedInvestor) {
      setConnectionMessage("");
      setConnectionStatus("idle");
      setConnectionFeedback("");
    }
  }, [selectedInvestor]);

  useEffect(() => {
    let isCurrentRequest = true;

    async function loadInvestors() {
      setInvestorsState({ status: "loading" });
      try {
        const response = await apiRequest("/api/startups/investors", {
          authenticated: true,
        });
        const investors = parseInvestorDirectory(response);
        if (isCurrentRequest) {
          setInvestorsState({ status: "success", investors });
        }
      } catch (error) {
        if (!isCurrentRequest) {
          return;
        }

        if (error instanceof InvalidInvestorDirectoryError) {
          setInvestorsState({
            status: "malformed",
            message: error.message,
          });
          return;
        }

        setInvestorsState({
          status: "error",
          message: getErrorMessage(error),
        });
      }
    }

    loadInvestors();
    return () => {
      isCurrentRequest = false;
    };
  }, [requestAttempt]);

  const filteredInvestors = useMemo(() => {
    if (investorsState.status !== "success") {
      return [];
    }

    const query = search.trim().toLocaleLowerCase();
    if (!query) {
      return investorsState.investors;
    }

    return investorsState.investors.filter((investor) =>
      [
        investor.investor_name,
        investor.investor_type,
        investor.preferred_sectors,
        investor.preferred_stages,
        investor.preferred_geography,
      ].some((field) =>
        String(field ?? "")
          .toLocaleLowerCase()
          .includes(query),
      ),
    );
  }, [investorsState, search]);

  function handleRetry() {
    setInvestorsState({ status: "loading" });
    setRequestAttempt((attempt) => attempt + 1);
  }

  async function sendConnectionRequest() {
    if (!selectedInvestor || connectionStatus === "loading") return;
    setConnectionStatus("loading");
    setConnectionFeedback("");
    try {
      await apiRequest("/api/connections", {
        method: "POST",
        authenticated: true,
        body: {
          candidate_id: selectedInvestor.id,
          candidate_role: "investor",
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

  return (
    <div className="page-view startup-investors">
      <section
        aria-labelledby="startup-investors-title"
        className="startup-dashboard-welcome"
      >
        <div>
          <p className="eyebrow">STARTUP WORKSPACE / DISCOVERY</p>
          <h2 id="startup-investors-title">Investor Directory</h2>
          <p>
            Discover investors whose interests and investment focus may align
            with your business.
          </p>
        </div>
        <span className="startup-dashboard-status startup-dashboard-status--success">
          <span aria-hidden="true" />
          Investor discovery
        </span>
      </section>

      <section
        aria-busy={investorsState.status === "loading"}
        aria-labelledby="startup-investors-list-title"
        className="startup-investors-section"
      >
        <div className="section-heading">
          <div>
            <p className="eyebrow">DISCOVERABLE PROFILES</p>
            <h3 id="startup-investors-list-title">Investor interests</h3>
          </div>
          {investorsState.status === "success" &&
            investorsState.investors.length > 0 && (
              <span className="section-heading-note">
                Showing {filteredInvestors.length} of{" "}
                {investorsState.investors.length}{" "}
                {investorsState.investors.length === 1 ? "investor" : "investors"}
              </span>
            )}
        </div>

        {investorsState.status === "success" && (
          <>
            <div className="startup-investors-search">
              <label htmlFor="startup-investor-search">
                Search investor profiles
              </label>
              <input
                autoComplete="off"
                id="startup-investor-search"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, type, sectors, stages, or geography"
                type="search"
                value={search}
              />
            </div>

            {investorsState.investors.length === 0 ? (
              <EmptyInvestors hasSearch={false} />
            ) : filteredInvestors.length === 0 ? (
              <EmptyInvestors
                hasSearch
                onClearSearch={() => setSearch("")}
              />
            ) : (
              <div className="startup-investors-grid">
                {filteredInvestors.map((investor) => (
                  <InvestorCard
                    investor={investor}
                    key={investor.id}
                    onViewDetails={() => setSelectedInvestor(investor)}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {investorsState.status === "loading" && <LoadingInvestors />}
        {(investorsState.status === "error" ||
          investorsState.status === "malformed") && (
          <div className="startup-investors-error" role="alert">
            <p>{investorsState.message}</p>
            <button onClick={handleRetry} type="button">
              Retry
            </button>
          </div>
        )}
      </section>

      {selectedInvestor && (
        <dialog
          aria-describedby="startup-investor-dialog-description"
          aria-labelledby="startup-investor-dialog-title"
          className="startup-investor-dialog"
          onClick={handleDialogClick}
          onClose={() => setSelectedInvestor(null)}
          ref={investorDialogRef}
        >
          <div className="startup-investor-dialog-content">
            <header className="startup-investor-dialog-heading">
              <div>
                <p className="eyebrow">INVESTOR PROFILE</p>
                <h2 id="startup-investor-dialog-title">
                  {displayText(selectedInvestor.investor_name)}
                </h2>
                <span className="startup-investor-type">
                  {selectedInvestor.investor_type}
                </span>
              </div>
              <button
                autoFocus
                aria-label="Close investor profile"
                className="startup-investor-dialog-close"
                onClick={() => investorDialogRef.current?.close()}
                type="button"
              >
                <span aria-hidden="true">×</span>
                Close
              </button>
            </header>

            <section
              aria-labelledby="startup-investor-dialog-description-title"
              className="startup-investor-dialog-description"
            >
              <h3 id="startup-investor-dialog-description-title">About</h3>
              <p id="startup-investor-dialog-description">
                {displayText(selectedInvestor.description)}
              </p>
            </section>

            <dl className="startup-investor-details startup-investor-dialog-details">
              <InvestorDetail
                label="Preferred sectors"
                value={displayText(selectedInvestor.preferred_sectors)}
              />
              <InvestorDetail
                label="Preferred funding stages"
                value={displayText(selectedInvestor.preferred_stages)}
              />
              <InvestorDetail
                label="Minimum investment (currency unverified)"
                value={formatAmount(selectedInvestor.min_investment) ?? "Not specified"}
              />
              <InvestorDetail
                label="Maximum investment (currency unverified)"
                value={formatAmount(selectedInvestor.max_investment) ?? "Not specified"}
              />
              <InvestorDetail
                label="Preferred geography"
                value={displayText(selectedInvestor.preferred_geography)}
              />
              <InvestorDetail
                label="Portfolio companies"
                value={displayText(selectedInvestor.portfolio_companies)}
                wide
              />
              <InvestorDetail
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
              <p>
                Limited public profile information may be shared with the
                recipient. This does not expose private account details.
              </p>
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

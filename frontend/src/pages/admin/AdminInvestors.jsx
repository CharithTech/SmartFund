import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/apiClient";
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

function parseInvestorProfile(profile) {
  if (
    typeof profile !== "object" ||
    profile === null ||
    Array.isArray(profile) ||
    !Number.isSafeInteger(profile.id) ||
    typeof profile.investor_name !== "string" ||
    !investorTypes.includes(profile.investor_type) ||
    typeof profile.description !== "string" ||
    !isOptionalString(profile.preferred_sectors) ||
    !isOptionalString(profile.preferred_stages) ||
    !isOptionalDecimal(profile.min_investment) ||
    !isOptionalDecimal(profile.max_investment) ||
    !isOptionalString(profile.preferred_geography) ||
    !isOptionalString(profile.portfolio_companies) ||
    !isOptionalString(profile.website) ||
    typeof profile.created_at !== "string" ||
    !Number.isFinite(Date.parse(profile.created_at)) ||
    typeof profile.updated_at !== "string" ||
    !Number.isFinite(Date.parse(profile.updated_at))
  ) {
    throw new Error("The server returned an invalid investor profile.");
  }

  return profile;
}

function parseInvestors(payload) {
  if (!Array.isArray(payload)) {
    throw new Error("The server returned an invalid investor directory.");
  }

  return payload.map(parseInvestorProfile);
}

function getErrorMessage(error) {
  return error instanceof Error && error.message
    ? error.message
    : "Unable to load investor profiles. Please try again.";
}

function displayText(value) {
  return typeof value === "string" && value.trim() ? value : "—";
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

function LoadingInvestors() {
  return (
    <div className="admin-investors-feedback" role="status">
      <span aria-hidden="true" className="admin-users-loading-mark" />
      <p>Loading investor profiles…</p>
    </div>
  );
}

function EmptyInvestors({ filtered }) {
  return (
    <div className="admin-investors-empty">
      <span aria-hidden="true" className="admin-users-empty-mark">
        SF
      </span>
      <h3>{filtered ? "No matching profiles" : "No investor profiles yet"}</h3>
      <p>
        {filtered
          ? "Try another search to find an investor profile."
          : "Investor profiles will appear here when they are registered."}
      </p>
    </div>
  );
}

function InvestorDetails({ profile }) {
  const websiteUrl = getSafeWebsiteUrl(profile.website);

  return (
    <details className="admin-investors-details">
      <summary>Profile details</summary>
      <dl className="admin-investors-detail-grid">
        <div className="admin-investors-detail-item admin-investors-detail-item--wide">
          <dt>Description</dt>
          <dd>{displayText(profile.description)}</dd>
        </div>
        <div className="admin-investors-detail-item">
          <dt>Preferred sectors</dt>
          <dd>{displayText(profile.preferred_sectors)}</dd>
        </div>
        <div className="admin-investors-detail-item">
          <dt>Preferred stages</dt>
          <dd>{displayText(profile.preferred_stages)}</dd>
        </div>
        <div className="admin-investors-detail-item">
          <dt>Minimum investment (currency unverified)</dt>
          <dd>{formatAmount(profile.min_investment) ?? "Not specified"}</dd>
        </div>
        <div className="admin-investors-detail-item">
          <dt>Maximum investment (currency unverified)</dt>
          <dd>{formatAmount(profile.max_investment) ?? "Not specified"}</dd>
        </div>
        <div className="admin-investors-detail-item admin-investors-detail-item--wide">
          <dt>Portfolio companies</dt>
          <dd>{displayText(profile.portfolio_companies)}</dd>
        </div>
        <div className="admin-investors-detail-item admin-investors-detail-item--wide">
          <dt>Website</dt>
          <dd>
            {websiteUrl ? (
              <a href={websiteUrl} rel="noreferrer" target="_blank">
                {profile.website}
              </a>
            ) : (
              displayText(profile.website)
            )}
          </dd>
        </div>
        <div className="admin-investors-detail-item">
          <dt>Profile created</dt>
          <dd>
            <time dateTime={profile.created_at}>
              {formatDateTime(profile.created_at)}
            </time>
          </dd>
        </div>
        <div className="admin-investors-detail-item">
          <dt>Last updated</dt>
          <dd>
            <time dateTime={profile.updated_at}>
              {formatDateTime(profile.updated_at)}
            </time>
          </dd>
        </div>
      </dl>
    </details>
  );
}

function InvestorTable({ profiles }) {
  return (
    <div className="admin-investors-table-scroll">
      <table className="admin-investors-table">
        <caption>
          Registered SmartFund investor profiles. Investment amounts have no
          currency specified by the profile schema.
        </caption>
        <thead>
          <tr>
            <th scope="col">Profile ID</th>
            <th scope="col">Investor name</th>
            <th scope="col">Investor type</th>
            <th scope="col">Preferred sectors</th>
            <th scope="col">Preferred stages</th>
            <th scope="col">Investment range</th>
            <th scope="col">Preferred geography</th>
            <th scope="col">More information</th>
          </tr>
        </thead>
        <tbody>
          {profiles.map((profile) => (
            <tr key={profile.id}>
              <td className="admin-investors-id">#{profile.id}</td>
              <td className="admin-investors-name">
                {displayText(profile.investor_name)}
              </td>
              <td>
                <span className="admin-investors-type">
                  {profile.investor_type}
                </span>
              </td>
              <td>{displayText(profile.preferred_sectors)}</td>
              <td>{displayText(profile.preferred_stages)}</td>
              <td className="admin-investors-amount">
                {formatInvestmentRange(
                  profile.min_investment,
                  profile.max_investment,
                )}
              </td>
              <td>{displayText(profile.preferred_geography)}</td>
              <td>
                <InvestorDetails profile={profile} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AdminInvestors() {
  const [requestAttempt, setRequestAttempt] = useState(0);
  const [profilesState, setProfilesState] = useState({ status: "loading" });
  const [search, setSearch] = useState("");

  useEffect(() => {
    let isCurrentRequest = true;

    async function loadInvestors() {
      setProfilesState({ status: "loading" });
      try {
        const response = await apiRequest("/api/admin/investors", {
          authenticated: true,
        });
        const profiles = parseInvestors(response);
        if (isCurrentRequest) {
          setProfilesState({ status: "success", profiles });
        }
      } catch (error) {
        if (isCurrentRequest) {
          setProfilesState({
            status: "error",
            message: getErrorMessage(error),
          });
        }
      }
    }

    loadInvestors();
    return () => {
      isCurrentRequest = false;
    };
  }, [requestAttempt]);

  const filteredProfiles = useMemo(() => {
    if (profilesState.status !== "success") {
      return [];
    }

    const query = search.trim().toLocaleLowerCase();
    return profilesState.profiles.filter((profile) => {
      const searchableFields = [
        profile.id,
        profile.investor_name,
        profile.investor_type,
        profile.description,
        profile.preferred_sectors,
        profile.preferred_stages,
        profile.min_investment,
        profile.max_investment,
        profile.preferred_geography,
        profile.portfolio_companies,
        profile.website,
        profile.created_at,
        profile.updated_at,
      ];

      return searchableFields.some((field) =>
        String(field ?? "")
          .toLocaleLowerCase()
          .includes(query),
      );
    });
  }, [profilesState, search]);

  function handleRetry() {
    setProfilesState({ status: "loading" });
    setRequestAttempt((attempt) => attempt + 1);
  }

  return (
    <div className="page-view admin-investors">
      <section
        aria-labelledby="admin-investors-title"
        className="admin-dashboard-intro"
      >
        <div>
          <p className="eyebrow">PLATFORM ADMINISTRATION / INVESTORS</p>
          <h2 id="admin-investors-title">Investor directory</h2>
          <p>
            Review investor profiles, investment preferences, and the context
            behind their focus.
          </p>
        </div>
        <span className="admin-dashboard-mark">INVESTOR PROFILES</span>
      </section>

      <section
        aria-busy={profilesState.status === "loading"}
        aria-labelledby="admin-investors-list-title"
        className="admin-investors-section"
      >
        <div className="section-heading">
          <div>
            <p className="eyebrow">PROFILE DIRECTORY</p>
            <h3 id="admin-investors-list-title">Investor profiles</h3>
          </div>
          {profilesState.status === "success" && (
            <span className="section-heading-note">
              Showing {filteredProfiles.length} of{" "}
              {profilesState.profiles.length}{" "}
              {profilesState.profiles.length === 1 ? "profile" : "profiles"}
            </span>
          )}
        </div>

        {profilesState.status === "success" && (
          <>
            <div className="admin-investors-controls">
              <label>
                <span>Search investor profiles</span>
                <input
                  autoComplete="off"
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search name, focus, location, or type"
                  type="search"
                  value={search}
                />
              </label>
            </div>

            {profilesState.profiles.length === 0 ? (
              <EmptyInvestors filtered={false} />
            ) : filteredProfiles.length === 0 ? (
              <EmptyInvestors filtered />
            ) : (
              <div className="admin-investors-table-card">
                <InvestorTable profiles={filteredProfiles} />
              </div>
            )}
          </>
        )}

        {profilesState.status === "loading" && <LoadingInvestors />}
        {profilesState.status === "error" && (
          <div className="admin-statistics-error" role="alert">
            <p>{profilesState.message}</p>
            <button onClick={handleRetry} type="button">
              Retry
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

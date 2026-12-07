import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/apiClient";
import { formatIndianAmount } from "../../utils/financial";

function isOptionalString(value) {
  return value === null || typeof value === "string";
}

function isOptionalDecimal(value) {
  return value === null || (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value));
}

function parseStartupProfile(profile) {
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
    typeof profile.created_at !== "string" ||
    !Number.isFinite(Date.parse(profile.created_at)) ||
    typeof profile.updated_at !== "string" ||
    !Number.isFinite(Date.parse(profile.updated_at))
  ) {
    throw new Error("The server returned an invalid startup profile.");
  }

  return profile;
}

function parseStartups(payload) {
  if (!Array.isArray(payload)) {
    throw new Error("The server returned an invalid startup directory.");
  }

  return payload.map(parseStartupProfile);
}

function getErrorMessage(error) {
  return error instanceof Error && error.message
    ? error.message
    : "Unable to load startup profiles. Please try again.";
}

function displayText(value) {
  return typeof value === "string" && value.trim() ? value : "—";
}

function formatAmount(value) {
  return value === null ? "—" : formatIndianAmount(value);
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

function LoadingStartups() {
  return (
    <div className="admin-startups-feedback" role="status">
      <span aria-hidden="true" className="admin-users-loading-mark" />
      <p>Loading startup profiles…</p>
    </div>
  );
}

function EmptyStartups({ filtered }) {
  return (
    <div className="admin-startups-empty">
      <span aria-hidden="true" className="admin-users-empty-mark">
        SF
      </span>
      <h3>{filtered ? "No matching profiles" : "No startup profiles yet"}</h3>
      <p>
        {filtered
          ? "Try another search to find a startup profile."
          : "Startup profiles will appear here when they are registered."}
      </p>
    </div>
  );
}

function StartupDetails({ profile }) {
  const websiteUrl = getSafeWebsiteUrl(profile.website);

  return (
    <details className="admin-startups-details">
      <summary>Profile details</summary>
      <dl className="admin-startups-detail-grid">
        <div className="admin-startups-detail-item admin-startups-detail-item--wide">
          <dt>Description</dt>
          <dd>{displayText(profile.description)}</dd>
        </div>
        <div className="admin-startups-detail-item">
          <dt>Business model</dt>
          <dd>{displayText(profile.business_model)}</dd>
        </div>
        <div className="admin-startups-detail-item">
          <dt>Founded</dt>
          <dd>{profile.founded_year ?? "—"}</dd>
        </div>
        <div className="admin-startups-detail-item">
          <dt>Annual revenue (currency unverified)</dt>
          <dd>{formatAmount(profile.annual_revenue)}</dd>
        </div>
        <div className="admin-startups-detail-item admin-startups-detail-item--wide">
          <dt>Traction</dt>
          <dd>{displayText(profile.traction_details)}</dd>
        </div>
        <div className="admin-startups-detail-item admin-startups-detail-item--wide">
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
        <div className="admin-startups-detail-item">
          <dt>Profile created</dt>
          <dd>
            <time dateTime={profile.created_at}>
              {formatDateTime(profile.created_at)}
            </time>
          </dd>
        </div>
        <div className="admin-startups-detail-item">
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

function StartupTable({ profiles }) {
  return (
    <div className="admin-startups-table-scroll">
      <table className="admin-startups-table">
        <caption>Registered SmartFund startup profiles</caption>
        <thead>
          <tr>
            <th scope="col">Profile ID</th>
            <th scope="col">Startup name</th>
            <th scope="col">Industry</th>
            <th scope="col">Location</th>
            <th scope="col">Funding stage</th>
            <th scope="col">Funding required</th>
            <th scope="col">More information</th>
          </tr>
        </thead>
        <tbody>
          {profiles.map((profile) => (
            <tr key={profile.id}>
              <td className="admin-startups-id">#{profile.id}</td>
              <td className="admin-startups-name">
                {displayText(profile.startup_name)}
              </td>
              <td>{displayText(profile.industry)}</td>
              <td>{displayText(profile.location)}</td>
              <td>
                <span className="admin-startups-stage">
                  {displayText(profile.funding_stage)}
                </span>
              </td>
              <td className="admin-startups-amount">
                {formatAmount(profile.funding_required)}
              </td>
              <td>
                <StartupDetails profile={profile} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AdminStartups() {
  const [requestAttempt, setRequestAttempt] = useState(0);
  const [profilesState, setProfilesState] = useState({ status: "loading" });
  const [search, setSearch] = useState("");

  useEffect(() => {
    let isCurrentRequest = true;

    async function loadStartups() {
      setProfilesState({ status: "loading" });
      try {
        const response = await apiRequest("/api/admin/startups", {
          authenticated: true,
        });
        const profiles = parseStartups(response);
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

    loadStartups();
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
        profile.startup_name,
        profile.description,
        profile.industry,
        profile.business_model,
        profile.founded_year,
        profile.location,
        profile.funding_stage,
        profile.funding_required,
        profile.annual_revenue,
        profile.traction_details,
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
    <div className="page-view admin-startups">
      <section
        aria-labelledby="admin-startups-title"
        className="admin-dashboard-intro"
      >
        <div>
          <p className="eyebrow">PLATFORM ADMINISTRATION / STARTUPS</p>
          <h2 id="admin-startups-title">Startup directory</h2>
          <p>
            Review startup profiles and the funding context they bring to
            SmartFund.
          </p>
        </div>
        <span className="admin-dashboard-mark">STARTUP PROFILES</span>
      </section>

      <section
        aria-busy={profilesState.status === "loading"}
        aria-labelledby="admin-startups-list-title"
        className="admin-startups-section"
      >
        <div className="section-heading">
          <div>
            <p className="eyebrow">PROFILE DIRECTORY</p>
            <h3 id="admin-startups-list-title">Startup profiles</h3>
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
            <div className="admin-startups-controls">
              <label>
                <span>Search startup profiles</span>
                <input
                  autoComplete="off"
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search name, industry, location, or stage"
                  type="search"
                  value={search}
                />
              </label>
            </div>

            {profilesState.profiles.length === 0 ? (
              <EmptyStartups filtered={false} />
            ) : filteredProfiles.length === 0 ? (
              <EmptyStartups filtered />
            ) : (
              <div className="admin-startups-table-card">
                <StartupTable profiles={filteredProfiles} />
              </div>
            )}
          </>
        )}

        {profilesState.status === "loading" && <LoadingStartups />}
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

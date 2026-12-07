import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { ApiError, apiRequest } from "../../services/apiClient";
import {
  appendUniqueMatches,
  InvalidMatchResponseError,
  parseMatchResponse,
} from "../../utils/matching";
import MatchCard from "./MatchCard";
import MatchDetailsDialog from "./MatchDetailsDialog";
import "./matches.css";

const PAGE_SIZE = 12;

function getMatchErrorState(error, profileType) {
  if (error instanceof InvalidMatchResponseError) {
    return {
      status: "malformed",
      message: error.message,
    };
  }
  if (error instanceof ApiError && error.status === 401) {
    return {
      status: "error",
      message: "Your session could not be verified. Sign in again to continue.",
    };
  }
  if (error instanceof ApiError && error.status === 403) {
    return {
      status: "error",
      message: "This account is not authorized to view these recommendations.",
    };
  }
  if (error instanceof ApiError && error.status === 404) {
    return {
      status: "missing_profile",
      message: `Create or complete your ${profileType} profile to receive recommendations.`,
    };
  }
  if (error instanceof ApiError && error.status === 422) {
    return {
      status: "error",
      message:
        "SmartFund could not validate this matching request. Review your profile and try again.",
    };
  }
  if (error instanceof ApiError && error.status === 0) {
    return {
      status: "error",
      message: error.message,
    };
  }
  if (error instanceof ApiError && error.status >= 500) {
    return {
      status: "error",
      message:
        "The matching service is temporarily unavailable. Please try again.",
    };
  }

  return {
    status: "error",
    message: "SmartFund could not load recommendations. Please try again.",
  };
}

function LoadingCards() {
  return (
    <div className="match-skeleton-list" aria-hidden="true">
      {Array.from({ length: 3 }, (_, index) => (
        <div className="match-skeleton-card" key={index}>
          <span className="match-skeleton-line match-skeleton-line--short" />
          <span className="match-skeleton-line match-skeleton-line--title" />
          <span className="match-skeleton-line" />
          <span className="match-skeleton-line match-skeleton-line--medium" />
          <span className="match-skeleton-block" />
        </div>
      ))}
    </div>
  );
}

function StatusPanel({ state, onRetry, profilePath }) {
  const missingProfile = state.status === "missing_profile";

  return (
    <section
      aria-labelledby="matches-status-title"
      className={`matches-status-panel${missingProfile ? " matches-status-panel--profile" : ""}`}
      role={missingProfile ? "status" : "alert"}
    >
      <p className="eyebrow">
        {missingProfile ? "PROFILE NEEDED" : "MATCHING UNAVAILABLE"}
      </p>
      <h3 id="matches-status-title">
        {missingProfile
          ? "Complete your profile to get started"
          : state.status === "malformed"
            ? "We couldn’t read these recommendations"
            : "Recommendations aren’t available right now"}
      </h3>
      <p>{state.message}</p>
      {missingProfile ? (
        <Link className="match-button match-button--primary" to={profilePath}>
          Open my profile
        </Link>
      ) : (
        <button
          className="match-button match-button--primary"
          onClick={onRetry}
          type="button"
        >
          Try again
        </button>
      )}
    </section>
  );
}

function SummaryMetric({ label, value, detail }) {
  return (
    <article className="matches-summary-card">
      <p>{label}</p>
      <strong>{value}</strong>
      <span>{detail}</span>
    </article>
  );
}

export default function MatchesPage({
  role,
  candidateType,
  endpoint,
  profilePath,
}) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [state, setState] = useState({ status: "loading" });
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState("");
  const [selection, setSelection] = useState(null);
  const [relationshipMap, setRelationshipMap] = useState({});
  const requestGeneration = useRef(0);
  const loadingMoreLock = useRef(false);
  const visibleState =
    state.userId === userId ? state : { status: "loading", userId };

  async function loadRelationshipStatuses(matches) {
    if (matches.length === 0) {
      return;
    }
    const ids = matches.map((match) => match.candidate.id);
    const query = new URLSearchParams({ candidate_role: candidateType });
    ids.forEach((id) => query.append("candidate_ids", String(id)));
    try {
      const payload = await apiRequest(`/api/connections/status?${query}`, {
        authenticated: true,
      });
      if (Array.isArray(payload)) {
        setRelationshipMap((current) => {
          const next = { ...current };
          payload.forEach((item) => {
            next[item.candidate_id] = item;
          });
          return next;
        });
      }
    } catch {
      // Relationship status is supplementary; matching remains available.
    }
  }

  useEffect(() => {
    const generation = requestGeneration.current + 1;
    requestGeneration.current = generation;
    loadingMoreLock.current = false;
    let isCurrent = true;

    setState({ status: "loading", userId });
    setIsLoadingMore(false);
    setLoadMoreError("");
    setSelection(null);

    if (!Number.isSafeInteger(userId) || userId < 1) {
      setState({
        status: "error",
        message: "Your SmartFund account could not be verified.",
        userId,
      });
      return () => {
        isCurrent = false;
      };
    }

    async function loadMatches() {
      try {
        const query = new URLSearchParams({
          limit: String(PAGE_SIZE),
          offset: "0",
        });
        const payload = await apiRequest(`${endpoint}?${query}`, {
          authenticated: true,
        });
        const response = parseMatchResponse(payload, {
          profileType: candidateType,
          expectedLimit: PAGE_SIZE,
          expectedOffset: 0,
        });
        if (isCurrent && requestGeneration.current === generation) {
          loadRelationshipStatuses(response.matches);
          setState({
            status: "success",
            response,
            matches: response.matches,
            nextOffset: response.offset + response.matches.length,
            userId,
          });
        }
      } catch (error) {
        if (isCurrent && requestGeneration.current === generation) {
          setState({ ...getMatchErrorState(error, role), userId });
        }
      }
    }

    loadMatches();

    return () => {
      isCurrent = false;
      if (requestGeneration.current === generation) {
        requestGeneration.current += 1;
      }
      loadingMoreLock.current = false;
    };
  }, [candidateType, endpoint, refreshVersion, userId]);

  function refreshMatches() {
    loadingMoreLock.current = false;
    setIsLoadingMore(false);
    setLoadMoreError("");
    setState({ status: "loading", userId });
    setRefreshVersion((version) => version + 1);
  }

  async function loadMore() {
    if (
      visibleState.status !== "success" ||
      loadingMoreLock.current ||
      visibleState.nextOffset >= visibleState.response.total_candidates
    ) {
      return;
    }

    const generation = requestGeneration.current;
    const requestUserId = userId;
    const offset = visibleState.nextOffset;
    loadingMoreLock.current = true;
    setIsLoadingMore(true);
    setLoadMoreError("");

    try {
      const query = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
      });
      const payload = await apiRequest(`${endpoint}?${query}`, {
        authenticated: true,
      });
      const response = parseMatchResponse(payload, {
        profileType: candidateType,
        expectedLimit: PAGE_SIZE,
        expectedOffset: offset,
      });
      if (
        requestGeneration.current !== generation ||
        userId !== requestUserId
      ) {
        return;
      }
      loadRelationshipStatuses(response.matches);

      setState((current) => {
        if (current.status !== "success" || current.userId !== requestUserId) {
          return current;
        }
        return {
          status: "success",
          response,
          matches: appendUniqueMatches(current.matches, response.matches),
          nextOffset: response.offset + response.matches.length,
          userId: requestUserId,
        };
      });
    } catch (error) {
      if (
        requestGeneration.current === generation &&
        userId === requestUserId
      ) {
        const errorState = getMatchErrorState(error, role);
        if (errorState.status === "error" || errorState.status === "malformed") {
          setLoadMoreError(errorState.message);
        } else {
          setState({ ...errorState, userId: requestUserId });
        }
      }
    } finally {
      if (requestGeneration.current === generation) {
        loadingMoreLock.current = false;
        setIsLoadingMore(false);
      }
    }
  }

  const heading =
    role === "startup" ? "Investor matches" : "Startup matches";
  const candidateLabel = candidateType;
  const matchingModeLabel =
    visibleState.status === "success" &&
    visibleState.response.matching_mode === "hybrid"
      ? "Hybrid matching"
      : "Structured matching";
  const insufficientCount =
    visibleState.status === "success"
      ? visibleState.matches.filter((match) => match.insufficient_evidence)
          .length
      : 0;
  const hasMore =
    visibleState.status === "success" &&
    visibleState.nextOffset < visibleState.response.total_candidates;
  const hasNoUsableEvidence =
    visibleState.status === "success" &&
    visibleState.matches.length > 0 &&
    visibleState.matches.every(
      (match) => match.compatibility_score === null,
    );

  return (
    <div className="page-view matches-page">
      <section
        aria-labelledby="matches-title"
        className="startup-dashboard-welcome matches-hero"
      >
        <div>
          <p className="eyebrow">
            {role === "startup" ? "STARTUP WORKSPACE" : "INVESTOR WORKSPACE"} /
            MATCHES
          </p>
          <h2 id="matches-title">{heading}</h2>
          <p>
            AI-powered recommendations rank {candidateLabel}s whose profile
            details align with what you’ve shared.
          </p>
        </div>
        <button
          aria-label="Refresh recommendations"
          className="match-button match-button--secondary matches-refresh"
          disabled={visibleState.status === "loading"}
          onClick={refreshMatches}
          type="button"
        >
          <span aria-hidden="true">↻</span>
          {visibleState.status === "loading" ? "Loading…" : "Refresh"}
        </button>
      </section>

      {visibleState.status === "success" && (
        <>
          <section aria-label="Recommendation summary" className="matches-summary">
            <SummaryMetric
              detail="Across all eligible profiles"
              label="Potential matches"
              value={visibleState.response.total_candidates}
            />
            <SummaryMetric
              detail={`of ${visibleState.response.total_candidates} total`}
              label="Loaded recommendations"
              value={visibleState.matches.length}
            />
            <SummaryMetric
              detail="Among loaded recommendations"
              label="With limited evidence"
              value={insufficientCount}
            />
            <SummaryMetric
              detail={
                visibleState.response.semantic_available
                  ? "Semantic inference is available"
                  : "Semantic inference is unavailable"
              }
              label="Matching approach"
              value={matchingModeLabel}
            />
          </section>

          <div
            className={`matches-mode-note${visibleState.response.matching_mode === "structured_only" ? " matches-mode-note--fallback" : ""}`}
            role="status"
          >
            <span aria-hidden="true" className="matches-mode-mark" />
            <p>
              {visibleState.response.matching_mode === "hybrid"
                ? "Recommendations combine structured profile compatibility and semantic relevance."
                : "Semantic inference is temporarily unavailable. Recommendations are based on structured profile compatibility only."}
            </p>
            <span className="matches-scoring-version">
              {visibleState.response.scoring_version}
            </span>
          </div>

          {hasNoUsableEvidence && (
            <div className="matches-evidence-note" role="status">
              These profiles do not yet share enough comparable details for a
              compatibility score. Review the explanations and complete your
              profile to improve the available evidence.
            </div>
          )}

          {visibleState.matches.length === 0 ? (
            <section className="matches-empty" role="status">
              <span aria-hidden="true" className="matches-empty-mark">
                SF
              </span>
              <p className="eyebrow">NO RECOMMENDATIONS YET</p>
              <h3>No eligible {candidateLabel}s to show</h3>
              <p>
                Recommendations appear when discoverable, active {candidateLabel}
                {" "}profiles are available.
              </p>
            </section>
          ) : (
            <section
              aria-busy={isLoadingMore}
              aria-label="Ranked recommendations"
              className="matches-results"
            >
              <div className="matches-results-heading">
                <div>
                  <p className="eyebrow">RANKED FOR YOUR PROFILE</p>
                  <h3>Recommendations</h3>
                </div>
                <span>
                  Showing {visibleState.matches.length} of{" "}
                  {visibleState.response.total_candidates}
                </span>
              </div>

              <div className="matches-grid">
                {visibleState.matches.map((match, index) => {
                  const rank = index + 1;
                  return (
                    <MatchCard
                      key={match.candidate.id}
                      match={match}
                      candidateType={candidateType}
                      rank={rank}
                      relationship={relationshipMap[match.candidate.id]}
                      onExplain={() =>
                        setSelection({ match, rank, view: "explanation" })
                      }
                      onViewProfile={() =>
                        setSelection({ match, rank, view: "profile" })
                      }
                      onConnect={() =>
                        setSelection({ match, rank, view: "connect" })
                      }
                    />
                  );
                })}
              </div>

              {loadMoreError && (
                <div className="matches-load-error" role="alert">
                  <p>{loadMoreError}</p>
                  <button
                    className="match-button match-button--secondary"
                    onClick={loadMore}
                    type="button"
                  >
                    Retry loading more
                  </button>
                </div>
              )}

              {(hasMore || isLoadingMore) && (
                <div className="matches-pagination">
                  <p>
                    The list follows SmartFund’s recommendation order. Summary
                    counts above describe loaded results where noted.
                  </p>
                  <button
                    className="match-button match-button--primary"
                    disabled={isLoadingMore}
                    onClick={loadMore}
                    type="button"
                  >
                    {isLoadingMore ? "Loading more…" : "Load more"}
                  </button>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {visibleState.status === "loading" && (
        <section aria-busy="true" className="matches-loading">
          <div className="matches-loading-copy" role="status">
            <span aria-hidden="true" className="matches-loading-mark" />
            <div>
              <p className="eyebrow">PREPARING YOUR RECOMMENDATIONS</p>
              <h3>Comparing profile details</h3>
              <p>
                Matching can take a little longer while semantic inference
                initializes. Your results will appear here when ready.
              </p>
            </div>
          </div>
          <LoadingCards />
        </section>
      )}

      {(visibleState.status === "error" ||
        visibleState.status === "malformed" ||
        visibleState.status === "missing_profile") && (
        <StatusPanel
          onRetry={refreshMatches}
          profilePath={profilePath}
          state={visibleState}
        />
      )}

      <MatchDetailsDialog
        onClose={() => setSelection(null)}
        candidateType={candidateType}
        selection={selection}
        role={role}
      />
    </div>
  );
}

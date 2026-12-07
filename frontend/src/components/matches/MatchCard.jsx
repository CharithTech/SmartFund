import { formatMatchAmount } from "../../utils/matching";

function displayText(value) {
  return typeof value === "string" && value.trim()
    ? value.trim()
    : "Not specified";
}

function formatInvestmentRange(profile) {
  const minimum = formatMatchAmount(
    profile.min_investment,
    profile.min_investment_currency,
  );
  const maximum = formatMatchAmount(
    profile.max_investment,
    profile.max_investment_currency,
  );
  const hasMinimum = profile.min_investment !== null;
  const hasMaximum = profile.max_investment !== null;

  if (hasMinimum && hasMaximum) {
    return `${minimum} – ${maximum}`;
  }
  if (hasMinimum) {
    return `From ${minimum}`;
  }
  if (hasMaximum) {
    return `Up to ${maximum}`;
  }
  return "Not specified";
}

function MatchDetail({ label, value }) {
  return (
    <div className="match-card-detail">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function formatScore(value) {
  return value === null ? "Insufficient information" : `${Math.round(value)}%`;
}

function getScoreTone(score) {
  if (score === null) {
    return "unknown";
  }
  if (score >= 75) {
    return "strong";
  }
  if (score >= 50) {
    return "considered";
  }
  return "limited";
}

export default function MatchCard({
  match,
  candidateType,
  rank,
  onExplain,
  onViewProfile,
  onConnect,
  relationship,
}) {
  const profile = match.candidate.profile;
  const isInvestorCandidate = candidateType === "investor";
  const name = isInvestorCandidate
    ? profile.investor_name
    : profile.startup_name;
  const subtitle = isInvestorCandidate
    ? profile.investor_type
    : profile.industry;
  const description = displayText(profile.description);
  const scoreTone = getScoreTone(match.compatibility_score);

  return (
    <article
      aria-labelledby={`match-title-${match.candidate.id}`}
      className="match-card"
    >
      <div className="match-card-rank" aria-label={`Recommendation rank ${rank}`}>
        <span>RANK</span>
        <strong>{String(rank).padStart(2, "0")}</strong>
      </div>

      <div className="match-card-main">
        <header className="match-card-heading">
          <div className="match-card-title-group">
            <p className="eyebrow">
              {isInvestorCandidate ? "INVESTOR PROFILE" : "STARTUP PROFILE"}
            </p>
            <h3 id={`match-title-${match.candidate.id}`}>{displayText(name)}</h3>
            <span className="match-card-subtitle">{displayText(subtitle)}</span>
          </div>
          <div className={`match-compatibility match-compatibility--${scoreTone}`}>
            <span>Compatibility</span>
            <strong>{formatScore(match.compatibility_score)}</strong>
          </div>
        </header>

        <p className="match-card-description">{description}</p>

        <dl className="match-card-details">
          {isInvestorCandidate ? (
            <>
              <MatchDetail
                label="Preferred sectors"
                value={displayText(profile.preferred_sectors)}
              />
              <MatchDetail
                label="Preferred stages"
                value={displayText(profile.preferred_stages)}
              />
              <MatchDetail
                label="Investment range"
                value={formatInvestmentRange(profile)}
              />
              <MatchDetail
                label="Geography"
                value={displayText(profile.preferred_geography)}
              />
            </>
          ) : (
            <>
              <MatchDetail
                label="Funding stage"
                value={displayText(profile.funding_stage)}
              />
              <MatchDetail
                label="Location"
                value={displayText(profile.location)}
              />
              <MatchDetail
                label="Funding required"
                value={formatMatchAmount(
                  profile.funding_required,
                  profile.funding_required_currency,
                )}
              />
              <MatchDetail
                label="Business model"
                value={displayText(profile.business_model)}
              />
            </>
          )}
        </dl>

        <div
          aria-label="Recommendation metrics"
          className="match-card-metrics"
        >
          <div>
            <span>Evidence coverage</span>
            <strong>{Math.round(match.evidence_coverage)}%</strong>
          </div>
          <div>
            <span>Ranking score</span>
            <strong>{Math.round(match.ranking_score)}%</strong>
          </div>
          <div>
            <span>Evidence quality</span>
            <strong>
              {match.insufficient_evidence ? "Limited" : "Usable"}
            </strong>
          </div>
        </div>

        <section
          aria-label="Key match reasons"
          className="match-card-reasons"
        >
          <h4>Why it stands out</h4>
          {match.reasons.length > 0 ? (
            <ul>
              {match.reasons.slice(0, 2).map((reason, index) => (
                <li key={`${index}-${reason}`}>{reason}</li>
              ))}
            </ul>
          ) : (
            <p>
              No positive compatibility signals were identified in the
              available profile data.
            </p>
          )}
          {match.limitations.length > 0 && (
            <p className="match-card-limitation">
              {match.limitations[0]}
              {match.limitations.length > 1
                ? ` + ${match.limitations.length - 1} more limitation${match.limitations.length === 2 ? "" : "s"}`
                : ""}
            </p>
          )}
        </section>

        <footer className="match-card-actions">
          {relationship?.status === "none" && (
            <button
              className="match-button match-button--secondary"
              onClick={onConnect}
              type="button"
            >
              Connect
            </button>
          )}
          {relationship?.status === "pending" && (
            <button className="match-button match-button--secondary" disabled type="button">
              {relationship.direction === "incoming" ? "Request received" : "Request sent"}
            </button>
          )}
          {relationship?.status === "accepted" && (
            <button className="match-button match-button--secondary" disabled type="button">
              Connected
            </button>
          )}
          <button
            className="match-button match-button--secondary"
            onClick={onExplain}
            type="button"
          >
            Why this match?
          </button>
          <button
            className="match-button match-button--primary"
            onClick={onViewProfile}
            type="button"
          >
            View profile
          </button>
        </footer>
      </div>
    </article>
  );
}

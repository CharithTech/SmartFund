import { useEffect, useRef, useState } from "react";
import { formatMatchAmount, getFactorLabel } from "../../utils/matching";
import { apiRequest } from "../../services/apiClient";

function displayText(value) {
  return typeof value === "string" && value.trim()
    ? value.trim()
    : "Not specified";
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

function DialogDetail({ label, value, wide = false }) {
  return (
    <div
      className={`match-dialog-detail${wide ? " match-dialog-detail--wide" : ""}`}
    >
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function ProfileDetails({ profile, candidateType }) {
  const isStartup = candidateType === "startup";
  const websiteUrl = getSafeWebsiteUrl(profile.website);

  return (
    <>
      <section className="match-dialog-description">
        <h3>About</h3>
        <p>{displayText(profile.description)}</p>
      </section>
      <dl className="match-dialog-details">
        {isStartup ? (
          <>
            <DialogDetail label="Industry" value={displayText(profile.industry)} />
            <DialogDetail
              label="Funding stage"
              value={displayText(profile.funding_stage)}
            />
            <DialogDetail
              label="Location"
              value={displayText(profile.location)}
            />
            <DialogDetail
              label="Business model"
              value={displayText(profile.business_model)}
            />
            <DialogDetail
              label="Founded"
              value={profile.founded_year ?? "Not specified"}
            />
            <DialogDetail
              label="Funding required"
              value={formatMatchAmount(
                profile.funding_required,
                profile.funding_required_currency,
              )}
            />
            <DialogDetail
              label="Annual revenue"
              value={formatMatchAmount(
                profile.annual_revenue,
                profile.annual_revenue_currency,
              )}
            />
            <DialogDetail
              label="Traction"
              value={displayText(profile.traction_details)}
              wide
            />
          </>
        ) : (
          <>
            <DialogDetail
              label="Investor type"
              value={displayText(profile.investor_type)}
            />
            <DialogDetail
              label="Preferred sectors"
              value={displayText(profile.preferred_sectors)}
            />
            <DialogDetail
              label="Preferred funding stages"
              value={displayText(profile.preferred_stages)}
            />
            <DialogDetail
              label="Minimum investment"
              value={formatMatchAmount(
                profile.min_investment,
                profile.min_investment_currency,
              )}
            />
            <DialogDetail
              label="Maximum investment"
              value={formatMatchAmount(
                profile.max_investment,
                profile.max_investment_currency,
              )}
            />
            <DialogDetail
              label="Preferred geography"
              value={displayText(profile.preferred_geography)}
            />
            <DialogDetail
              label="Portfolio companies"
              value={displayText(profile.portfolio_companies)}
              wide
            />
          </>
        )}
        <DialogDetail
          label="Website"
          value={
            websiteUrl ? (
              <a href={websiteUrl} rel="noopener noreferrer" target="_blank">
                {websiteUrl}
                <span aria-hidden="true"> ↗</span>
              </a>
            ) : (
              "Not specified"
            )
          }
          wide
        />
      </dl>
    </>
  );
}

function formatFactorScore(score) {
  return score === null ? "Not enough information" : `${Math.round(score * 100)}%`;
}

function FactorBreakdown({ factors }) {
  if (factors.length === 0) {
    return <p>No compatibility factors were returned for this recommendation.</p>;
  }

  return (
    <ul className="match-factor-list">
      {factors.map((factor, index) => (
        <li
          className={`match-factor match-factor--${factor.status}`}
          key={`${factor.factor}-${index}`}
        >
          <div className="match-factor-heading">
            <h3>{getFactorLabel(factor.factor)}</h3>
            <span className={`match-factor-status match-factor-status--${factor.status}`}>
              {factor.status === "unknown"
                ? "Unknown"
                : factor.status.charAt(0).toUpperCase() +
                  factor.status.slice(1)}
            </span>
          </div>
          <dl className="match-factor-metrics">
            <div>
              <dt>Score</dt>
              <dd>{formatFactorScore(factor.score)}</dd>
            </div>
            <div>
              <dt>Weight</dt>
              <dd>{factor.weight}</dd>
            </div>
          </dl>
          <p>{factor.explanation}</p>
        </li>
      ))}
    </ul>
  );
}

function MatchExplanation({ match }) {
  return (
    <>
      <p className="match-dialog-intro">
        Evidence coverage is the share of matching weight supported by the
        available profile details. Lower coverage means more of this comparison
        is unknown.
      </p>
      <section aria-labelledby="match-factor-title" className="match-dialog-section">
        <h3 id="match-factor-title">Compatibility breakdown</h3>
        <FactorBreakdown factors={match.factors} />
      </section>
      <div className="match-dialog-explanations">
        <section aria-labelledby="match-reasons-title">
          <h3 id="match-reasons-title">Positive reasons</h3>
          {match.reasons.length > 0 ? (
            <ul>
              {match.reasons.map((reason, index) => (
                <li key={`${index}-${reason}`}>{reason}</li>
              ))}
            </ul>
          ) : (
            <p>No positive reasons were returned.</p>
          )}
        </section>
        <section aria-labelledby="match-limitations-title">
          <h3 id="match-limitations-title">Limitations</h3>
          {match.limitations.length > 0 ? (
            <ul>
              {match.limitations.map((limitation, index) => (
                <li key={`${index}-${limitation}`}>{limitation}</li>
              ))}
            </ul>
          ) : (
            <p>No limitations were returned for the available factors.</p>
          )}
        </section>
      </div>
      <p className="match-disclaimer">
        These recommendations describe profile compatibility only. They are
        not investment probabilities, funding guarantees, or predictions of
        startup success.
      </p>
    </>
  );
}

function AIInsights({ candidateId, role, matchId }) {
  const [disclosed, setDisclosed] = useState(false);
  const [status, setStatus] = useState("idle");
  const [insights, setInsights] = useState(null);
  const [error, setError] = useState("");
  const generation = useRef(0);

  useEffect(() => {
    generation.current += 1;
    setDisclosed(false);
    setStatus("idle");
    setInsights(null);
    setError("");
  }, [candidateId, matchId, role]);

  async function generate() {
    if (!disclosed) {
      setDisclosed(true);
      return;
    }
    if (status === "loading") {
      return;
    }

    const currentGeneration = generation.current + 1;
    generation.current = currentGeneration;
    setStatus("loading");
    setError("");
    try {
      const routeRole = role === "startup" ? "startups" : "investors";
      const payload = await apiRequest(
        `/api/${routeRole}/matches/${candidateId}/explanation`,
        { method: "POST", authenticated: true },
      );
      if (generation.current === currentGeneration) {
        setInsights(payload);
        setStatus("success");
      }
    } catch (requestError) {
      if (generation.current === currentGeneration) {
        setError(
          requestError?.message ||
            "AI service temporarily unavailable. The original match factors remain available.",
        );
        setStatus("error");
      }
    }
  }

  return (
    <section className="match-ai-insights" aria-labelledby="match-ai-title">
      <h3 id="match-ai-title">AI Match Insights</h3>
      {!disclosed && status === "idle" && (
        <p className="match-ai-disclosure">
          Generating insights will send minimized matching-factor information
          to Google Gemini for processing. It does not send profile text,
          names, contact details, or financial amounts. Provider data-use
          terms apply.
        </p>
      )}
      {disclosed && status === "idle" && (
        <p className="match-ai-disclosure match-ai-disclosure--ready">
          External processing disclosure shown. Continue only if you intend
          to send the minimized evidence to the external AI service.
        </p>
      )}
      {status === "loading" && (
        <p role="status">Generating AI insights…</p>
      )}
      {status === "error" && (
        <p className="match-ai-error" role="alert">{error}</p>
      )}
      {insights && (
        <div className="match-ai-result">
          <p className="match-ai-source">
            {insights.explanation_source === "gemini"
              ? "AI-generated insights"
              : "Deterministic fallback explanations"}
          </p>
          <p>{insights.summary}</p>
          <div>
            <h4>Strengths</h4>
            <ul>
              {insights.strengths.map((item, index) => (
                <li key={`${index}-${item}`}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Important limitations</h4>
            <ul>
              {insights.limitations.map((item, index) => (
                <li key={`${index}-${item}`}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Suggested questions</h4>
            <ul>
              {insights.suggested_questions.map((item, index) => (
                <li key={`${index}-${item}`}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <button
        className="match-button match-button--secondary"
        disabled={status === "loading"}
        onClick={generate}
        type="button"
      >
        {status === "loading"
          ? "Generating…"
          : status === "success"
            ? "Regenerate AI insights"
            : status === "error"
              ? "Retry AI insights"
              : disclosed
                ? "Send for AI insights"
                : "Generate AI insights"}
      </button>
    </section>
  );
}

function FeedbackControls({ candidateId, candidateType, matchId }) {
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");
  const generation = useRef(0);

  useEffect(() => {
    generation.current += 1;
    setValue("");
    setReason("");
    setComment("");
    setStatus("idle");
    setMessage("");
  }, [candidateId, candidateType, matchId]);

  async function saveFeedback() {
    if (!value || status === "loading") return;
    const current = generation.current + 1;
    generation.current = current;
    setStatus("loading");
    setMessage("");
    try {
      const payload = await apiRequest(
        `/api/matches/${candidateId}/feedback`,
        {
          method: "PUT",
          authenticated: true,
          body: {
            candidate_id: candidateId,
            candidate_role: candidateType,
            feedback_value: value,
            reason: reason || null,
            comment: comment || null,
          },
        },
      );
      if (generation.current === current) {
        setStatus("success");
        setMessage("Feedback saved.");
      }
    } catch (error) {
      if (generation.current === current) {
        setStatus("error");
        setMessage(error?.message || "Feedback could not be saved.");
      }
    }
  }

  return (
    <section className="match-feedback" aria-labelledby="match-feedback-title">
      <h3 id="match-feedback-title">Was this recommendation helpful?</h3>
      <div className="match-feedback-options">
        {[
          ["helpful", "Helpful"],
          ["not_helpful", "Not helpful"],
        ].map(([option, label]) => (
          <label key={option}>
            <input
              checked={value === option}
              name="match-feedback"
              onChange={() => setValue(option)}
              type="radio"
            />
            {label}
          </label>
        ))}
      </div>
      {value === "not_helpful" && (
        <label className="match-feedback-field">
          Reason
          <select value={reason} onChange={(event) => setReason(event.target.value)}>
            <option value="">No reason selected</option>
            <option value="industry_mismatch">Industry mismatch</option>
            <option value="funding_stage_mismatch">Funding-stage mismatch</option>
            <option value="investment_range_mismatch">Investment-range mismatch</option>
            <option value="geographic_mismatch">Geographic mismatch</option>
            <option value="insufficient_information">Insufficient information</option>
            <option value="other">Other</option>
          </select>
        </label>
      )}
      <label className="match-feedback-field">
        Optional comment
        <textarea
          maxLength={500}
          onChange={(event) => setComment(event.target.value)}
          placeholder="Brief context (optional)"
          value={comment}
        />
      </label>
      {message && <p role="status">{message}</p>}
      <button
        className="match-button match-button--secondary"
        disabled={!value || status === "loading"}
        onClick={saveFeedback}
        type="button"
      >
        {status === "loading" ? "Saving…" : "Save feedback"}
      </button>
    </section>
  );
}

function ConnectPanel({ match, candidateType, role, onCancel }) {
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("idle");
  const [feedback, setFeedback] = useState("");
  const generation = useRef(0);

  useEffect(() => {
    generation.current += 1;
    setStatus("idle");
    setFeedback("");
  }, [match?.candidate.id]);

  async function sendRequest() {
    if (status === "loading") return;
    const current = generation.current + 1;
    generation.current = current;
    setStatus("loading");
    setFeedback("");
    try {
      await apiRequest("/api/connections", {
        method: "POST",
        authenticated: true,
        body: {
          candidate_id: match.candidate.id,
          candidate_role: candidateType,
          request_message: message.trim() || null,
        },
      });
      if (generation.current === current) {
        setStatus("success");
        setFeedback("Connection request sent.");
      }
    } catch (error) {
      if (generation.current === current) {
        setStatus("error");
        setFeedback(error?.message || "The connection request could not be sent.");
      }
    }
  }

  const name = candidateType === "investor"
    ? match.candidate.profile.investor_name
    : match.candidate.profile.startup_name;

  return (
    <section className="match-connect-panel">
      <p className="eyebrow">CONNECTION REQUEST</p>
      <h3>{name}</h3>
      <p>
        Sending a request shares limited public profile information with this
        recipient, even if your general discovery setting is private.
      </p>
      <label className="match-feedback-field">
        Optional introductory message
        <textarea
          maxLength={500}
          onChange={(event) => setMessage(event.target.value)}
          value={message}
        />
      </label>
      {feedback && <p role="status" className={status === "error" ? "match-ai-error" : ""}>{feedback}</p>}
      <div className="match-connect-actions">
        <button
          className="match-button match-button--secondary"
          onClick={onCancel}
          type="button"
        >
          Cancel
        </button>
        <button
          className="match-button match-button--primary"
          disabled={status === "loading" || status === "success"}
          onClick={sendRequest}
          type="button"
        >
          {status === "loading" ? "Sending…" : "Send request"}
        </button>
      </div>
    </section>
  );
}

export default function MatchDetailsDialog({
  selection,
  candidateType,
  onClose,
  role,
}) {
  const dialogRef = useRef(null);
  const match = selection?.match;
  const profile = match?.candidate.profile;
  const isExplanation = selection?.view === "explanation";
  const isConnect = selection?.view === "connect";
  const title =
    candidateType === "startup"
      ? profile?.startup_name
      : profile?.investor_name;

  useEffect(() => {
    if (selection && dialogRef.current && !dialogRef.current.open) {
      dialogRef.current.showModal();
    }
  }, [selection]);

  function closeDialog() {
    dialogRef.current?.close();
  }

  function handleBackdropClick(event) {
    if (event.target === event.currentTarget) {
      closeDialog();
    }
  }

  if (!selection || !match || !profile) {
    return null;
  }

  return (
    <dialog
      aria-describedby="match-dialog-subtitle"
      aria-labelledby="match-dialog-title"
      aria-modal="true"
      className="match-dialog"
      onClick={handleBackdropClick}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          closeDialog();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        closeDialog();
      }}
      onClose={onClose}
      ref={dialogRef}
    >
      <div className="match-dialog-content">
        <header className="match-dialog-header">
          <div>
            <p className="eyebrow">
              {isExplanation
                ? "MATCH CONTEXT"
                : isConnect
                  ? "CONNECTION"
                  : "PUBLIC PROFILE"}
            </p>
            <h2 id="match-dialog-title">{displayText(title)}</h2>
            <p id="match-dialog-subtitle">
              {isExplanation
                ? "The factors and explanations returned by SmartFund matching."
                : isConnect
                  ? "Send a professional request to this candidate."
                : "Profile details shared for discovery and matching."}
            </p>
          </div>
          <button
            autoFocus
            aria-label="Close match details"
            className="match-dialog-close"
            onClick={closeDialog}
            type="button"
          >
            <span aria-hidden="true">×</span>
            Close
          </button>
        </header>
        {isExplanation ? (
          <>
            <MatchExplanation match={match} />
            <FeedbackControls
              candidateId={match.candidate.id}
              candidateType={candidateType}
              matchId={`${match.candidate.id}-${match.compatibility_score}-${match.evidence_coverage}`}
            />
            <AIInsights
              candidateId={match.candidate.id}
              matchId={`${match.candidate.id}-${match.compatibility_score}-${match.evidence_coverage}`}
              role={role}
            />
          </>
        ) : isConnect ? (
          <ConnectPanel
            candidateType={candidateType}
            match={match}
            onCancel={closeDialog}
            role={role}
          />
        ) : (
          <ProfileDetails candidateType={candidateType} profile={profile} />
        )}
      </div>
    </dialog>
  );
}

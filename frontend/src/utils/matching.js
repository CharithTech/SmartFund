import { formatIndianAmount } from "./financial.js";

const amountPattern = /^(?:\d+(?:\.\d*)?|\.\d+)$/;
const investorTypes = new Set(["Angel", "VC", "Corporate VC"]);
const factorStatuses = new Set([
  "compatible",
  "incompatible",
  "partial",
  "unknown",
]);

export class InvalidMatchResponseError extends Error {
  constructor() {
    super("SmartFund returned matching data in an unexpected format.");
    this.name = "InvalidMatchResponseError";
  }
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOptionalString(value) {
  return value === undefined || value === null || typeof value === "string";
}

function isOptionalAmount(value) {
  if (value === undefined || value === null) {
    return true;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0;
  }
  return (
    typeof value === "string" &&
    amountPattern.test(value) &&
    Number.isFinite(Number(value))
  );
}

function optionalString(value) {
  return value ?? null;
}

function parsePublicProfile(profile, profileType, candidateId) {
  if (
    !isRecord(profile) ||
    !Number.isSafeInteger(profile.id) ||
    profile.id < 1 ||
    profile.id !== candidateId
  ) {
    throw new InvalidMatchResponseError();
  }

  if (profileType === "startup") {
    if (
      typeof profile.startup_name !== "string" ||
      typeof profile.description !== "string" ||
      typeof profile.industry !== "string" ||
      typeof profile.funding_stage !== "string" ||
      !isOptionalString(profile.business_model) ||
      !(
        profile.founded_year === undefined ||
        profile.founded_year === null ||
        Number.isSafeInteger(profile.founded_year)
      ) ||
      !isOptionalString(profile.location) ||
      !isOptionalAmount(profile.funding_required) ||
      !isOptionalAmount(profile.annual_revenue) ||
      !isOptionalString(profile.funding_required_currency) ||
      !isOptionalString(profile.annual_revenue_currency) ||
      !isOptionalString(profile.traction_details) ||
      !isOptionalString(profile.website)
    ) {
      throw new InvalidMatchResponseError();
    }

    return {
      id: profile.id,
      startup_name: profile.startup_name,
      description: profile.description,
      industry: profile.industry,
      business_model: optionalString(profile.business_model),
      founded_year: profile.founded_year ?? null,
      location: optionalString(profile.location),
      funding_stage: profile.funding_stage,
      funding_required: optionalString(profile.funding_required),
      annual_revenue: optionalString(profile.annual_revenue),
      funding_required_currency: optionalString(
        profile.funding_required_currency,
      ),
      annual_revenue_currency: optionalString(profile.annual_revenue_currency),
      traction_details: optionalString(profile.traction_details),
      website: optionalString(profile.website),
    };
  }

  if (
    typeof profile.investor_name !== "string" ||
    !investorTypes.has(profile.investor_type) ||
    typeof profile.description !== "string" ||
    !isOptionalString(profile.preferred_sectors) ||
    !isOptionalString(profile.preferred_stages) ||
    !isOptionalAmount(profile.min_investment) ||
    !isOptionalAmount(profile.max_investment) ||
    !isOptionalString(profile.min_investment_currency) ||
    !isOptionalString(profile.max_investment_currency) ||
    !isOptionalString(profile.preferred_geography) ||
    !isOptionalString(profile.portfolio_companies) ||
    !isOptionalString(profile.website)
  ) {
    throw new InvalidMatchResponseError();
  }

  return {
    id: profile.id,
    investor_name: profile.investor_name,
    investor_type: profile.investor_type,
    description: profile.description,
    preferred_sectors: optionalString(profile.preferred_sectors),
    preferred_stages: optionalString(profile.preferred_stages),
    min_investment: optionalString(profile.min_investment),
    max_investment: optionalString(profile.max_investment),
    min_investment_currency: optionalString(profile.min_investment_currency),
    max_investment_currency: optionalString(profile.max_investment_currency),
    preferred_geography: optionalString(profile.preferred_geography),
    portfolio_companies: optionalString(profile.portfolio_companies),
    website: optionalString(profile.website),
  };
}

function parseMatchResult(result, profileType) {
  if (
    !isRecord(result) ||
    !isRecord(result.candidate) ||
    !Number.isSafeInteger(result.candidate.id) ||
    result.candidate.id < 1 ||
    !Number.isFinite(result.evidence_coverage) ||
    result.evidence_coverage < 0 ||
    result.evidence_coverage > 100 ||
    !Number.isFinite(result.ranking_score) ||
    result.ranking_score < 0 ||
    result.ranking_score > 100 ||
    !(
      result.compatibility_score === null ||
      (Number.isFinite(result.compatibility_score) &&
        result.compatibility_score >= 0 &&
        result.compatibility_score <= 100)
    ) ||
    typeof result.insufficient_evidence !== "boolean" ||
    !Array.isArray(result.factors) ||
    !result.factors.every(
      (factor) =>
        isRecord(factor) &&
        typeof factor.factor === "string" &&
        factor.factor.trim().length > 0 &&
        Number.isSafeInteger(factor.weight) &&
        factor.weight >= 0 &&
        (factor.score === null ||
          (Number.isFinite(factor.score) &&
            factor.score >= 0 &&
            factor.score <= 1)) &&
        factorStatuses.has(factor.status) &&
        typeof factor.explanation === "string",
    ) ||
    !Array.isArray(result.reasons) ||
    !result.reasons.every((reason) => typeof reason === "string") ||
    !Array.isArray(result.limitations) ||
    !result.limitations.every((limitation) => typeof limitation === "string")
  ) {
    throw new InvalidMatchResponseError();
  }

  return {
    candidate: {
      id: result.candidate.id,
      profile: parsePublicProfile(
        result.candidate.profile,
        profileType,
        result.candidate.id,
      ),
    },
    compatibility_score: result.compatibility_score,
    evidence_coverage: result.evidence_coverage,
    ranking_score: result.ranking_score,
    insufficient_evidence: result.insufficient_evidence,
    factors: result.factors.map((factor) => ({
      factor: factor.factor,
      weight: factor.weight,
      score: factor.score,
      status: factor.status,
      explanation: factor.explanation,
    })),
    reasons: [...result.reasons],
    limitations: [...result.limitations],
  };
}

export function parseMatchResponse(
  payload,
  { profileType, expectedLimit, expectedOffset } = {},
) {
  if (
    !isRecord(payload) ||
    !["startup", "investor"].includes(profileType) ||
    typeof payload.scoring_version !== "string" ||
    !payload.scoring_version.trim() ||
    !["hybrid", "structured_only"].includes(payload.matching_mode) ||
    typeof payload.semantic_available !== "boolean" ||
    (payload.matching_mode === "hybrid") !== payload.semantic_available ||
    !Number.isSafeInteger(payload.total_candidates) ||
    payload.total_candidates < 0 ||
    !Number.isSafeInteger(payload.limit) ||
    payload.limit < 1 ||
    payload.limit > 100 ||
    !Number.isSafeInteger(payload.offset) ||
    payload.offset < 0 ||
    (expectedLimit !== undefined && payload.limit !== expectedLimit) ||
    (expectedOffset !== undefined && payload.offset !== expectedOffset) ||
    !Array.isArray(payload.matches) ||
    payload.matches.length > payload.limit ||
    payload.matches.length > payload.total_candidates ||
    (payload.matches.length === 0 &&
      payload.offset < payload.total_candidates)
  ) {
    throw new InvalidMatchResponseError();
  }

  const matches = payload.matches.map((result) =>
    parseMatchResult(result, profileType),
  );
  const ids = new Set(matches.map((match) => match.candidate.id));
  if (ids.size !== matches.length) {
    throw new InvalidMatchResponseError();
  }

  return {
    scoring_version: payload.scoring_version,
    matching_mode: payload.matching_mode,
    semantic_available: payload.semantic_available,
    total_candidates: payload.total_candidates,
    limit: payload.limit,
    offset: payload.offset,
    matches,
  };
}

export function appendUniqueMatches(existing, incoming) {
  const seen = new Set(existing.map((match) => match.candidate.id));
  const appended = [];

  for (const match of incoming) {
    if (!seen.has(match.candidate.id)) {
      seen.add(match.candidate.id);
      appended.push(match);
    }
  }

  return [...existing, ...appended];
}

export function formatMatchAmount(amount, currency) {
  if (amount === null || amount === undefined || amount === "") {
    return formatIndianAmount(amount);
  }
  if (currency === "INR") {
    return formatIndianAmount(amount, { currencyVerified: true });
  }

  const formatted = formatIndianAmount(amount).replace(
    / \(currency unverified\)$/,
    "",
  );
  if (typeof currency === "string" && currency.trim()) {
    return `${formatted} ${currency.trim()} (unverified)`;
  }
  return `${formatted} (currency unverified)`;
}

export function getFactorLabel(factor) {
  const labels = {
    sector: "Industry and sector compatibility",
    funding_stage: "Funding-stage compatibility",
    financial: "Financial compatibility",
    geography: "Geographic compatibility",
    semantic: "Semantic profile similarity",
  };

  return (
    labels[factor] ??
    factor
      .split(/[_\s]+/)
      .filter(Boolean)
      .map((word) => word[0].toUpperCase() + word.slice(1))
      .join(" ")
  );
}

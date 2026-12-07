import assert from "node:assert/strict";
import test from "node:test";
import {
  appendUniqueMatches,
  formatMatchAmount,
  parseMatchResponse,
} from "../src/utils/matching.js";
import { parseConnectionStatus } from "../src/utils/connections.js";

function makeStartupMatch(id, compatibilityScore = 72.5) {
  return {
    candidate: {
      id,
      profile: {
        id,
        startup_name: `Startup ${id}`,
        description: "A public profile",
        industry: "FinTech",
        business_model: null,
        founded_year: null,
        location: null,
        funding_stage: "Seed",
        funding_required: "500000.00",
        annual_revenue: null,
        funding_required_currency: "INR",
        annual_revenue_currency: null,
        traction_details: null,
        website: null,
        private_email: "must-not-be-retained",
      },
    },
    compatibility_score: compatibilityScore,
    evidence_coverage: 75,
    ranking_score: 54.375,
    insufficient_evidence: false,
    factors: [
      {
        factor: "financial",
        weight: 20,
        score: null,
        status: "unknown",
        explanation: "Currency could not be verified.",
      },
    ],
    reasons: ["Industry aligns."],
    limitations: ["Currency could not be verified."],
  };
}

function makePage(matches, overrides = {}) {
  return {
    scoring_version: "hybrid-v1",
    matching_mode: "hybrid",
    semantic_available: true,
    total_candidates: matches.length,
    limit: 12,
    offset: 0,
    matches,
    ...overrides,
  };
}

function makeInvestorMatch(id, compatibilityScore = null) {
  return {
    candidate: {
      id,
      profile: {
        id,
        investor_name: `Investor ${id}`,
        investor_type: "VC",
        description: "A public investor profile",
        preferred_sectors: "FinTech",
        preferred_stages: "Seed",
        min_investment: null,
        max_investment: "2000000.00",
        min_investment_currency: null,
        max_investment_currency: null,
        preferred_geography: null,
        portfolio_companies: null,
        website: null,
      },
    },
    compatibility_score: compatibilityScore,
    evidence_coverage: 25,
    ranking_score: 0,
    insufficient_evidence: true,
    factors: [
      {
        factor: "financial",
        weight: 20,
        score: null,
        status: "unknown",
        explanation: "Financial amounts are unverified.",
      },
    ],
    reasons: [],
    limitations: ["Financial amounts are unverified."],
  };
}

test("parses public startup profile data without reordering matches", () => {
  const response = parseMatchResponse(
    makePage([makeStartupMatch(4), makeStartupMatch(2)]),
    { profileType: "startup", expectedLimit: 12, expectedOffset: 0 },
  );

  assert.deepEqual(
    response.matches.map((match) => match.candidate.id),
    [4, 2],
  );
  assert.equal(response.matches[0].factors[0].score, null);
  assert.equal(response.matches[0].candidate.profile.private_email, undefined);
});

test("parses investor candidates and preserves null compatibility scores", () => {
  const response = parseMatchResponse(
    makePage([makeInvestorMatch(3)]),
    { profileType: "investor" },
  );

  assert.equal(response.matches[0].candidate.profile.investor_name, "Investor 3");
  assert.equal(response.matches[0].compatibility_score, null);
  assert.equal(response.matches[0].factors[0].score, null);
});

test("accepts an empty structured-only response", () => {
  const response = parseMatchResponse(
    makePage([], {
      total_candidates: 0,
      matching_mode: "structured_only",
      semantic_available: false,
    }),
    { profileType: "startup" },
  );

  assert.equal(response.matches.length, 0);
  assert.equal(response.matching_mode, "structured_only");
});

test("rejects an empty first page when the backend reports candidates", () => {
  assert.throws(
    () =>
      parseMatchResponse(
        makePage([], { total_candidates: 2 }),
        { profileType: "startup" },
      ),
    /unexpected format/,
  );
});

test("rejects malformed matching metadata and duplicate candidate IDs", () => {
  assert.throws(
    () =>
      parseMatchResponse(makePage([makeStartupMatch(1)], { limit: 0 }), {
        profileType: "investor",
      }),
    /unexpected format/,
  );
  assert.throws(
    () =>
      parseMatchResponse(makePage([makeStartupMatch(1), makeStartupMatch(1)]), {
        profileType: "investor",
      }),
    /unexpected format/,
  );
});

test("keeps the first result and ranking order when appending duplicate pages", () => {
  const first = makeStartupMatch(1);
  const second = makeStartupMatch(2);
  const appended = appendUniqueMatches([first], [
    makeStartupMatch(1, 10),
    second,
  ]);

  assert.deepEqual(
    appended.map((match) => match.candidate.id),
    [1, 2],
  );
  assert.equal(appended[0].compatibility_score, 72.5);
});

test("formats financial amounts only as INR when confirmed", () => {
  assert.equal(formatMatchAmount("500000.00", "INR"), "₹5,00,000.00");
  assert.equal(
    formatMatchAmount("500000.00", "USD"),
    "5,00,000.00 USD (unverified)",
  );
  assert.equal(
    formatMatchAmount("500000.00", null),
    "5,00,000.00 (currency unverified)",
  );
  assert.equal(formatMatchAmount(null, "INR"), "Not specified");
});

test("parses relationship status and rejects malformed values", () => {
  assert.deepEqual(
    parseConnectionStatus([
      { candidate_id: 3, status: "pending", direction: "outgoing", connection_id: 8 },
    ]),
    [{ candidate_id: 3, status: "pending", direction: "outgoing", connection_id: 8 }],
  );
  assert.throws(
    () => parseConnectionStatus([{ candidate_id: 0, status: "unknown" }]),
    /unexpected/i,
  );
});

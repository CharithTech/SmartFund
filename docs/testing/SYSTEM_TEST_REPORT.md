# SmartFund Combined Stage 6 System Test Report

## Environment

- Backend: FastAPI, Python 3.13 virtual environment
- Frontend: React, Vite
- Database: PostgreSQL 19, local development database
- Vector store: ChromaDB 1.5.9
- Embedding model: `sentence-transformers/all-MiniLM-L6-v2`
- Browser verification: integrated Chromium/Playwright

## Automated Verification

| Area | Actual result |
|---|---|
| Backend unit/API suite | 39 tests passed |
| Frontend Node suite | 8 tests passed |
| Python syntax compilation | Passed |
| pip check | Passed |
| Production frontend build | Passed |
| Production npm dependency audit | 0 vulnerabilities |

## Live PostgreSQL Concurrency

Executed against a uniquely named disposable PostgreSQL database. Separate sessions used synchronized concurrent inserts and row-locking transitions.

- Concurrent startup/investor direction inserts: one active relationship; duplicate insert attempts rejected.
- Concurrent accept/withdraw transitions: one transition completed and the conflicting transition returned no state change.
- Final state remained consistent and exactly one notification was created.
- The disposable database was removed after verification.

## Database Integrity

Live PostgreSQL inspection confirmed:

- `users`
- `startup_profiles`
- `investor_profiles`
- `connections`
- `recommendation_feedback`
- `notifications`

Verified primary keys, foreign keys, status checks, initiator checks, distinct-user check, feedback uniqueness, notification types and connection partial unique index.

A database trigger is not currently present to prevent direct database inserts from creating same-role relationships. Application APIs enforce opposite roles. This is a remaining database-hardening limitation unless a migration is separately approved.

## Authentication and Authorization

- Startup and investor login succeeded with synthetic isolated accounts.
- Public admin registration was rejected.
- Unauthenticated connection and notification routes returned 401.
- Existing role-specific routes and frontend redirection remained functional.
- Cross-account access is protected in isolated interaction tests.
- Inactive counterpart state transitions are blocked.

## Matching Evaluation

A two-case synthetic dataset was used only to demonstrate ranking behavior. The dataset is too small for statistically meaningful conclusions.

One case was explicitly labeled relevant and aligned semantically and structurally; the second was labeled irrelevant. Existing hybrid ranking returned the relevant case first.

- Precision@2: 0.5
- Recall@2: 1.0
- Dataset size: 2
- Relevance labels: explicitly assigned synthetic business-fit labels

These values are not accuracy claims and do not represent real-world ground truth.

## Performance

Ten-request local development samples:

| Operation | Median | Min | Max |
|---|---:|---:|---:|
| Authentication | 599.9 ms | 508.5 ms | 688.7 ms |
| Profile retrieval | 12.4 ms | 8.5 ms | 21.9 ms |
| Discovery | 12.8 ms | 10.0 ms | 17.9 ms |
| Warm startup matching | 133.3 ms | 83.7 ms | 530.6 ms |
| Connection listing | 6.1 ms | 5.4 ms | 8.7 ms |
| Notification retrieval | 5.1 ms | 4.6 ms | 5.4 ms |

Small-dataset development measurements only. They do not represent production scalability.

## ChromaDB

- Persistent client available.
- Startup and investor collections verified.
- 384-dimensional embedding validation and reopen behavior passed.
- PostgreSQL remains the eligibility authority.
- Stale and hidden candidate vectors cannot bypass PostgreSQL eligibility checks.

## AI Explanations

- Real Gemini inference was previously verified.
- Structured response validation, unsupported evidence rejection and deterministic fallback passed.
- Generic frontend terminology remained intact.
- Ordinary UI uses generic AI terminology while preserving the external-processing disclosure.
- No additional real-provider request was made during this stage.

## Browser and Responsive Verification

Actual browser verification passed for:

- Startup login and role redirection.
- Investor login and role redirection.
- Startup discovery.
- Startup Matches with populated candidates.
- Connection navigation.
- Match explanation dialog and AI disclosure.
- Desktop 1440 x 900 and tablet 768 x 1024 no horizontal page overflow.
- Mobile 390 x 844 Connections page loaded at the existing 320px minimum layout.

Physical keyboard-only automation and all visual color-contrast judgments remain manual.

## Security and Privacy

- Public registration exposes only startup and investor roles.
- JWT bearer authentication protects sensitive routes.
- Cross-account and inactive-account checks are present.
- Historical connection records now omit counterpart profile details.
- Terminal and inactive participant transitions are blocked.
- A development CORS gap for `127.0.0.1` was found and corrected.
- Secrets remain in ignored local environment files and no secret values are stored in source.
- OneDrive synchronization remains a local operational risk for `.env`, ChromaDB, and backups; `.gitignore` excludes database backups.

Development CORS and environment secrets require production hardening before deployment.

## Defects Corrected

1. Added `127.0.0.1:5173` to local development CORS origins.
2. Added row locking to connection accept/decline/withdraw/disconnect transitions.
3. Hid historical and unavailable counterpart profile details.
4. Blocked relationship transitions when the other participant is inactive.

## Remaining Limitations

- No database trigger for direct same-role relationship inserts.
- Mobile/browser accessibility claims are limited by not having a full automated accessibility scanner.
- Real provider smoke testing was not repeated unnecessarily.
- AI evaluation dataset is too small for statistically meaningful ranking claims.
- Synthetic UI accounts and profiles were removed after verification.

## Stage 6 Completion Update

### Reproducible AI evaluation

The original 2-candidate evaluation is replaced by a 10-scenario, 100-candidate synthetic evaluation using the actual local `sentence-transformers/all-MiniLM-L6-v2` model.

Artifacts:

- Dataset: `docs/evaluation/synthetic_matching_dataset.json`
- Reproducible runner: `backend/scripts/evaluate_matching.py`
- Complete results: `docs/evaluation/synthetic_matching_results.json`

Aggregate results:

| Approach | P@1 | P@3 | P@5 | Recall@3 | Recall@5 | NDCG@3 | NDCG@5 | MRR |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Structured-only | 1.000 | 0.500 | 0.420 | 0.717 | 1.000 | 0.960 | 0.895 | 1.000 |
| Semantic-only | 0.000 | 0.333 | 0.220 | 0.483 | 0.517 | 0.565 | 0.570 | 0.417 |
| Hybrid-v1 | 0.000 | 0.500 | 0.420 | 0.717 | 1.000 | 0.662 | 0.674 | 0.500 |

Relevance labels were assigned before ranking from predefined synthetic patterns. These metrics are reproducible ranking diagnostics, not real-world accuracy measurements.

### Authenticated API concurrency

Using a disposable PostgreSQL database:

- Opposite-direction request pair: 201 plus 409.
- Duplicate request pair: 201 plus 409.
- Concurrent accept/withdraw: 200 accepted plus 409 pending-state conflict.
- Repeated acceptance: 409.
- Final accepted relationship count was 1 on both participant lists.
- Participant notifications remained consistent.
- The disposable database was removed.

### Prepared database hardening

Migration `backend/migrations/20261206_harden_connection_participant_roles.sql` was prepared and verified in an isolated PostgreSQL database.

- Same-role insert rejection: passed.
- Role change with existing connections: rejected.
- Not applied to `smartfund_db` without separate live authorization.

### Final performance

Validated 10-sample local API measurements:

| Operation | Median | Min | Max |
|---|---:|---:|---:|
| Startup cold matching | 952.2 ms (one cold sample) | - | - |
| Startup warm matching | 744.9 ms | 626.1 ms | 808.3 ms |
| Investor warm matching | 724.8 ms | 675.6 ms | 860.7 ms |
| Startup profile | 539.6 ms | 479.5 ms | 602.3 ms |

Successful startup matching population: 6. Successful investor matching population: 6.

Temporary isolated Chroma reuse measurement:

- Local inference median: 187.0 ms
- Persisted reuse median: 96.4 ms
- Min/max local: 170.0 / 269.4 ms
- Min/max reuse: 92.4 / 100.1 ms

This small local comparison supports an embedding-reuse latency benefit but does not establish production speed or ranking accuracy.

### Browser and accessibility

Actual Chromium checks passed for login and role redirection, startup/investor discovery and Matches, desktop 1440x900, tablet 768x1024 and mobile 390x844. Login viewport widths had zero horizontal overflow.

Keyboard Tab navigation reached the skip link and visible form controls. Native dialog behavior provides focus containment and Escape handling; full automated contrast and screen-reader verification remains manual.

## Final evaluation and vector consistency correction

Completed 2026-12-06. The original evaluation files and historical Stage 6 metrics above are retained unchanged. The versioned artifacts below supersede their methodology, not their historical evidence.

### Historical baseline limitations and metric correction

The v1 dataset repeated the same requester and candidate templates for each direction; its scenario names did not isolate their named conditions, and relevance was assigned from a candidate variant number. The v1 hybrid P@1 of 0.000 therefore reflected labels that marked structurally compatible, semantically favored candidates irrelevant. The 10 cases represented only two distinct profile setups (one per direction), plus a label exception.

The v1 NDCG implementation used only the retrieved top-K labels to construct IDCG, rather than all relevance labels in that scenario. Recomputing against the unchanged v1 labels and actual local model gives:

| Historical method | v1 reported NDCG@3 | Corrected v1 NDCG@3 | v1 reported NDCG@5 | Corrected v1 NDCG@5 |
|---|---:|---:|---:|---:|
| Structured-only | 0.960 | 0.745 | 0.895 | 0.895 |
| Semantic-only | 0.565 | 0.340 | 0.570 | 0.358 |
| Hybrid-v1 | 0.662 | 0.524 | 0.674 | 0.674 |

V1 precision, recall and MRR calculations were correct. V1 NDCG@5 happened to be correct for structured and hybrid because all relevant candidates were retrieved by rank 5; semantic NDCG@5 was also affected by the denominator defect.

### Versioned v2 dataset and rubric

Artifacts:

- Dataset: [synthetic_matching_dataset_v2.json](../evaluation/synthetic_matching_dataset_v2.json)
- Runner: [evaluate_matching.py](../../backend/scripts/evaluate_matching.py)
- Results: [synthetic_matching_results_v2.json](../evaluation/synthetic_matching_results_v2.json)
- Focused tests: [test_evaluate_matching.py](../../backend/tests/test_evaluate_matching.py)

The reproducible runner authors labels and writes the dataset before loading the local Sentence Transformer. Every candidate has a named business-fit case and a written relevance rationale; no matching score is used to set or revise labels. The pre-ranking ordinal rubric is: 0 = explicit incompatibility; 1 = plausible but partial or incomplete evidence; 2 = strong verified sector, stage, geography and funding fit. Missing optional evidence and unverified currency are not treated as hard incompatibilities. NDCG uses graded gain `2^relevance - 1`; precision/recall/MRR treat relevance greater than zero as relevant.

Validation found 10 distinct requesters, 100 distinct candidate profile configurations, 10 candidates per scenario, five cases in each direction, 50 relevant judgments (20 grade 2, 30 grade 1), five sectors (FinTech, HealthTech, EdTech, AgriTech, SaaS), four stages and four geographies. Each scenario includes strong overall fit, strong semantic/weak structured fit, strong structured/weak semantic fit, partial funding, financial incompatibility, geographic mismatch, missing optional evidence and unverified currency cases.

The evaluation used the actual local `sentence-transformers/all-MiniLM-L6-v2` model with Hugging Face offline mode. Hybrid ordering mirrors the production API’s rounded ranking-score, compatibility, evidence-coverage and candidate-ID tie-breaks. Production matching weights, formulas and eligibility rules were not changed.

### Actual v2 comparison

Metrics are macro-averaged over the ten scenarios. Each scenario has 10 candidates and 5 relevant candidates; the resulting counts and per-scenario metrics are saved in the results artifact.

| Method | Precision@1 | Precision@3 | Precision@5 | Recall@3 | Recall@5 | NDCG@3 | NDCG@5 | MRR |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Structured-only | 1.000 | 1.000 | 0.700 | 0.600 | 0.700 | 0.976 | 0.882 | 1.000 |
| Semantic-only | 0.500 | 0.567 | 0.520 | 0.340 | 0.520 | 0.381 | 0.419 | 0.675 |
| Hybrid-v1 | 1.000 | 0.900 | 0.760 | 0.540 | 0.760 | 0.725 | 0.801 | 1.000 |

Structured-only leads on P@3, Recall@3 and both MRR/NDCG@3; hybrid leads on P@5, Recall@5 and NDCG@5, while matching structured-only on P@1 and MRR. These are descriptive results for authored synthetic cases only—not statistical-significance, real-world prediction-accuracy or general-superiority claims.

### ChromaDB reconciliation and test isolation

Before cleanup, the configured target was confirmed as PostgreSQL `smartfund_db` on local port 5432 and the existing `backend/chroma` directory. Initial inventory was 5 eligible startup and 5 eligible investor profiles, with 8 startup and 7 investor vectors: four profile IDs had no PostgreSQL row and one startup vector belonged to a non-discoverable profile.

During the first full test pass, an isolated profile-update API test invoked the real synchronization service with a SQLite fixture and deleted the matching live non-discoverable startup vector (`startup:1`). This exposed a test-isolation gap; no PostgreSQL profile was changed. The integration tests now replace both matching-store injection and profile synchronization calls with isolated no-op behavior. Chroma persistence tests restore the prior directory and enabled setting after using their temporary directory. A subsequent complete backend run left the post-test 7/7 vector inventory unchanged.

The existing `reconcile_profiles` mechanism then ran against the confirmed target in a PostgreSQL read-only transaction. Immediately before reconciliation, counts were 7 startup / 7 investor, with eligible counts still 5 / 5 and only the four confirmed orphan IDs remaining. Reconciliation removed those four orphan vectors, reported no missing/stale eligible embeddings, and ended at 5 / 5 vectors. Its `ineligible_removed` counter reports successful per-profile delete calls, including calls where no vector remained; it is not interpreted as an additional count of vectors removed.

A fresh process reopened the persistent Chroma store. Each collection contained exactly the five currently eligible profile IDs; no IDs were missing, orphaned or ineligible. All retained vectors passed content-fingerprint, model identity, text-preparation-version and 384-dimensional finite-value checks. PostgreSQL was not modified. The complete backend suite passed after the isolation fix, and its post-suite inventory remained 7 / 7 before reconciliation; the reopened-store check verified the cleaned state afterward.

### Verification and remaining limitations

- Focused evaluation tests: 4 passed, including independently calculated NDCG, metric denominators/counts, dataset diversity and production hybrid tie-break behavior.
- Complete backend suite: 43 passed.
- Frontend tests: 8 passed.
- Production frontend build: passed.
- Chroma post-test isolation check: counts remained 7 / 7 before reconciliation.
- Chroma fresh-process persistence and eligibility check: 5 / 5 valid vectors, zero orphaned, ineligible or missing eligible vectors.

The evaluation remains synthetic and is not representative ground truth. The label rubric is explicit and reproducible but authored rather than independently adjudicated. The v1 artifacts remain historical and retain their original flawed NDCG values; corrected v1 values are documented above. No matching weights, production scoring formulas, eligibility rules, PostgreSQL records or Gemini configuration were changed.

## Combined Stage 7 final project preparation

### Scope and release classification

This round completed technical documentation, source-derived diagrams,
deployment-readiness guidance, demonstration preparation, requirements
traceability, and a non-destructive cleanup inventory. No application
algorithms, matching weights, database records, migrations, live vector
collections, or Gemini runtime configuration were changed. No public
deployment, paid service, database reset, password reset, or reseed was
performed.

**Classification: ready for a controlled local demonstration; not ready for a
public production release.** See
[DEPLOYMENT_READINESS.md](../deployment/DEPLOYMENT_READINESS.md) for gates and
[CLEANUP_INVENTORY.md](../deployment/CLEANUP_INVENTORY.md) for candidates that
were not deleted.

### Final automated verification run

| Check | Actual result |
|---|---|
| Complete backend unittest suite | **43 passed** |
| Frontend tests | **8 passed** |
| Python syntax compilation (`app`, `tests`, `scripts`) | **Passed** |
| `pip check` in the project virtual environment | **Passed; no broken requirements** |
| `npm run build` | **Passed**; Vite 6.4.6 generated production bundle |

These backend test fixtures use in-memory SQLite for API/database cases and a
temporary Chroma directory for persistence tests. Matching API integration
tests replace synchronization and vector-store injection. They do not target
the configured PostgreSQL database or live Chroma directory. This unit suite
does not repeat the separate PostgreSQL concurrency test or real Gemini
inference.

### Evaluation, concurrency, and performance evidence

The corrected version-2 evaluation is detailed in
[METHODOLOGY_AND_RESULTS.md](../evaluation/METHODOLOGY_AND_RESULTS.md). It
covers 10 distinct requesters, 100 distinct candidate configurations, five
scenarios in each matching direction, 50 relevant judgments, and actual local
`sentence-transformers/all-MiniLM-L6-v2` inference. Structured-only,
semantic-only, and production-weight hybrid results are retained per scenario
and in macro aggregate. Structured-only is stronger on several top-3 metrics;
hybrid leads on selected top-5 metrics. No real-world accuracy or universal
hybrid superiority is claimed.

The authenticated API concurrency results remain the previously recorded
isolated PostgreSQL run: opposite-direction and duplicate races returned
`201`/`409`; acceptance versus withdrawal returned one `200` and one `409`;
repeated acceptance returned `409`; participant authorization, final state,
and notification consistency were verified. It used synthetic accounts and a
uniquely named disposable database. It was not rerun as part of this
documentation-focused verification.

Existing Stage 6 performance values are preserved as preliminary local
measurements, not remeasured here: one cold startup match was 952.2 ms; 10 warm
startup requests had median/min/max 744.9/626.1/808.3 ms; 10 warm investor
requests had 724.8/675.6/860.7 ms. Both matching directions had six eligible
candidates. In the temporary candidate-vector comparison, local inference
median was 187.0 ms and persisted reuse median was 96.4 ms. That small sample
supports a local reuse-latency benefit only. The recorded summary has no
separate vector microbenchmark sample count and no admin dashboard latency
measurement; no production-scale claim is made.

### Browser and accessibility evidence

The project completion context confirms the Stage 1–6 manual regression work
was completed. The specific browser evidence preserved above records role
login/redirection, startup and investor discovery/matches, explanation dialog,
representative desktop/tablet/mobile views, and keyboard navigation; its
viewports were 1440x900, 768x1024, and 390x844. The earlier Stage 6 entry also
notes that an admin login was not completed in that particular round. Full
screen-reader, automated contrast, and production browser checks remain
unverified. The earlier documentation-only Stage 7 review did not repeat
manual checks because the UI had not changed at that point. The subsequent
registration release's manual integration confirmation is recorded below.

### Technical documentation and diagrams

The updated [README](../../README.md) includes actual setup, configuration,
run, and test instructions. Technical and source-derived documentation is
organized under:

- `docs/architecture/OVERVIEW.md` and `docs/architecture/API_AND_DATA.md`
- `docs/diagrams/README.md` and 12 editable Mermaid/PlantUML sources
- `docs/evaluation/METHODOLOGY_AND_RESULTS.md`
- `docs/testing/REQUIREMENTS_TRACEABILITY.md`
- `docs/deployment/DEPLOYMENT_READINESS.md` and `CLEANUP_INVENTORY.md`
- `docs/demonstration/DEMONSTRATION_SCRIPT.md`

The traceability matrix maps all objectives, core requirements, and milestone
tasks from the original `PROJECT_SPEC.md` and `TASKS.md`. At the Stage 6
baseline, it recorded partial vector retrieval, missing frontend registration,
limited admin moderation and audit support, and undeployed production
hardening. The registration gap has since been resolved; see the release
addendum below.

### Security, privacy, and remaining blockers

- Production CORS is not configurable and currently permits only local Vite
  origins; configure an explicit production allowlist before release.
- No production HTTPS endpoint, secret manager, rate limiting, monitoring,
  alerting, or hosting target is configured.
- The database migration process is manual. The role-integrity trigger was
  verified in isolation but was not applied to the existing database; doing so
  requires explicit owner approval and a fresh verified backup.
- ChromaDB is a local persistent store with process-local coordination; a
  multi-instance deployment needs a supported shared-store/coordination design.
- Gemini remains optional. A real synthetic smoke test was previously
  verified; no provider call was made in Stage 7. Account/model availability
  and cost controls must be checked before enabling it in production.
- The workspace is under OneDrive. Git exclusions do not prevent cloud sync of
  `.env`, database backups, or derived Chroma embeddings. Review sync and
  sharing before storing production data; no data was moved or deleted.
- A credential-like value had been present in the backend environment example
  during prior work; the example has been replaced with placeholders only. If
  that value was a real credential, the owner should rotate it. The actual
  `backend/.env` was not inspected or changed.
- The unused Stage 1 `WorkspacePage` fallback remains. The Stage 6 cleanup
  inventory's registration-later finding was resolved by the public
  registration page and sign-up link; the historical entry is annotated with
  its resolution.

No university-formatted report or presentation was generated because the
institutional template and formatting guidance have not been supplied.

## Public Registration Release Addendum (2026-12-12)

The public Startup/Investor registration flow is now implemented through the
existing `POST /api/auth/register` endpoint. The API accepts a full name, valid
email, password of at least eight characters, and `startup` or `investor`
role; it returns `201 Created` with a user response and does not issue a JWT.
Password confirmation is validated in the browser and is not included in the
request. Successful registration returns the user to sign-in. Profile
creation remains separate, and public Admin registration remains rejected.

### Automated release verification

| Area | Result |
|---|---|
| Backend unit/API suite | **47 passed** (`python -m unittest discover -s tests -v`) |
| Frontend Node suite | **13 passed** (`npm test`) |
| Production frontend build | **Passed** (`npm run build`) |

The backend tests use isolated SQLite fixtures and temporary Chroma storage.
The registration browser/API verification used a temporary SQLite database
with vector storage disabled; the temporary database was removed. Existing
accounts and vector collections were not modified.

### Owner-confirmed manual integration

The project owner confirmed all eight manual integration groups completed
successfully:

1. Registration and validation.
2. New Startup account creation.
3. Existing Investor dashboard, Discovery, and Matches updates.
4. New Investor account creation.
5. Existing Startup dashboard, Discovery, and Matches updates.
6. Admin dashboard statistics synchronization.
7. Discoverability and intelligent matching synchronization.
8. Authentication and responsive UI regression.

Email verification, OTP, and production registration abuse controls remain
future enhancements. Earlier Stage 6 test counts and limitations above are
historical results and have not been replaced by this addendum.

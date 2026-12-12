# SmartFund requirements traceability

This matrix maps the original objective/core requirement text in
[`PROJECT_SPEC.md`](../../PROJECT_SPEC.md) and each task bullet in
[`TASKS.md`](../../TASKS.md) to the current source and recorded verification.
Original wording is retained; implementation status does not redefine the
requirement. Completion evidence is consolidated in
[`SYSTEM_TEST_REPORT.md`](SYSTEM_TEST_REPORT.md).

Status terms:

- **Complete**: implemented and has relevant recorded verification.
- **Partial**: some behavior exists but the stated requirement is not fully met.
- **Not completed**: not implemented or deployed in the project.
- **Historical**: describes an earlier milestone baseline rather than current
  completion criteria.

## Project objectives

| ID | Original requirement | Implementation location | Verification evidence | Status | Remaining limitation |
|---|---|---|---|---|---|
| OBJ-01 | Provide role-based experiences for startups, investors, and administrators. | `frontend/src/App.jsx`; `frontend/src/utils/navigation.js`; `frontend/src/pages/` | Frontend tests/build; recorded three-role browser regression | Complete | None identified for the stated objective. |
| OBJ-02 | Capture structured startup and investor profiles. | `backend/app/models/`; `backend/app/schemas/`; `frontend/src/pages/startup/`; `frontend/src/pages/investor/` | Backend suite; recorded profile/browser checks | Complete | Profile field completeness remains user-supplied. |
| OBJ-03 | Use embeddings and vector search to support semantic matching. | `backend/app/services/semantic_matching.py`; `backend/app/services/matching.py`; `backend/app/vector/` | Real local model evaluation; Chroma persistence/reconciliation tests | Partial | Embeddings are used in scoring and cached in Chroma, but candidate retrieval is SQL enumeration, not vector nearest-neighbor search. |
| OBJ-04 | Use Gemini API capabilities to assist matching insights and platform interactions. | `backend/app/services/gemini_explanations.py`; `backend/app/api/startups.py`; `backend/app/api/investors.py` | Prior real-provider smoke test and mocked provider/fallback tests | Partial | Gemini supports requested match explanations only; it does not rank candidates or power other platform interactions. |
| OBJ-05 | Provide secure, maintainable APIs and a responsive web interface. | `backend/app/`; `frontend/src/` | Backend/frontend suites, production build, recorded responsive and keyboard checks | Partial | Production CORS, hosting security, full contrast/screen-reader evidence, rate limits, and production observability remain. |
| OBJ-06 | Build the platform in stages without coupling frontend and backend business logic. | Separate `frontend/` and `backend/`; HTTP API client | Source review; independent frontend build and backend suite | Complete | None identified for the stated separation. |

## Core requirements from `PROJECT_SPEC.md`

| ID | Original requirement | Implementation location | Verification evidence | Status | Remaining limitation |
|---|---|---|---|---|---|
| SPEC-01 | Independent frontend and backend applications. | `frontend/`; `backend/app/` | Independent frontend build and backend tests | Complete | None identified. |
| SPEC-02 | Secure environment-based configuration and secret management. | `backend/app/core/config.py`; `backend/.env.example`; `.gitignore` | Settings validation and source/config inspection | Partial | Local secrets can still sync through OneDrive; production secret store is not configured. |
| SPEC-03 | JWT authentication and role-based authorization. | `backend/app/api/auth.py`; `backend/app/core/security.py`; `frontend/src/auth/`; `frontend/src/pages/auth/`; `ProtectedRoute.jsx` | 47 backend tests, 13 frontend tests, production build, and owner-confirmed integration checks; see `SYSTEM_TEST_REPORT.md` | Complete | Public registration does not include email verification or OTP. |
| SPEC-04 | Startup and investor profile management. | `backend/app/api/startups.py`; `backend/app/api/investors.py`; profile pages/schemas/models | Backend suite and recorded profile regression | Complete | None identified in the requested scope. |
| SPEC-05 | Admin user and platform-management capabilities. | `backend/app/api/admin.py`; `frontend/src/pages/admin/` | Backend suite; recorded admin feature checks | Partial | Account activation, profile viewing, counts, and vector tools exist; content moderation and broad platform management do not. |
| SPEC-06 | Semantic embedding generation and vector-based retrieval. | `backend/app/services/semantic_matching.py`; `backend/app/vector/`; matching APIs | Actual Sentence Transformer evaluation; Chroma persistence and reconciliation | Partial | Persistent candidate vectors are reused, but matching does not query Chroma for nearest neighbors. |
| SPEC-07 | AI-assisted startup-investor matching explanations. | `backend/app/services/gemini_explanations.py`; role matching explanation routes; `MatchDetailsDialog.jsx` | Real-provider smoke test previously recorded; mocked schema/fallback tests | Complete | Provider access is account/region dependent; no provider call was repeated for Stage 7. |
| SPEC-08 | PostgreSQL persistence through SQLAlchemy. | `backend/app/db/`; `backend/app/models/`; `backend/migrations/` | PostgreSQL concurrency/schema verification recorded; SQLite-isolated unit/API suite | Complete | SQL migrations are manual and no migration ledger exists. |
| SPEC-09 | RESTful, documented FastAPI APIs. | `backend/app/main.py`; `backend/app/api/`; `backend/app/schemas/`; `docs/architecture/API_AND_DATA.md` | Route/schema source review; OpenAPI provided by FastAPI | Complete | Public production API-doc exposure policy is not configured. |
| SPEC-10 | Responsive Tailwind CSS interface. | `frontend/src/`; `frontend/tailwind.config.js`; `frontend/postcss.config.js` | Frontend tests/build; recorded 1440, 768, and 390-pixel browser checks | Complete | Full contrast and screen-reader testing remains. |
| SPEC-11 | Modular and maintainable project structure. | `backend/app/{api,core,db,models,schemas,services,vector}`; `frontend/src/` | Source review; test/build outcomes | Complete | No independent maintainability audit was performed. |

## Historical initial scope

| ID | Original requirement | Implementation location | Verification evidence | Status | Remaining limitation |
|---|---|---|---|---|---|
| HIST-01 | “The initial implementation includes project structure and configuration only. Authentication, database models, matching algorithms, and user interfaces are milestone work for later development phases.” | Original statement in `PROJECT_SPEC.md`; later work is in `backend/` and `frontend/` | Subsequent milestone source and reports | Historical | This is an initial-stage snapshot, not an assertion that the current application is only a scaffold. |

## Milestone tasks from `TASKS.md`

| ID | Original task | Implementation location | Verification evidence | Status | Remaining limitation |
|---|---|---|---|---|---|
| M1-01 | Create the React/Vite frontend structure. | `frontend/` | Frontend tests and production build | Complete | None identified. |
| M1-02 | Create the FastAPI backend structure. | `backend/app/` | Backend tests and Python compilation | Complete | None identified. |
| M1-03 | Add environment examples and ignore rules. | `backend/.env.example`; `frontend/.env.example`; `.gitignore` | Configuration inspection | Complete | Ignore rules do not prevent OneDrive synchronization. |
| M1-04 | Document architecture and setup. | `README.md`; `docs/architecture/`; `docs/deployment/` | Source cross-check and documentation review | Complete | Hosting-specific configuration is intentionally not selected. |
| M1-05 | Define project scope and roles. | `PROJECT_SPEC.md`; `docs/architecture/OVERVIEW.md` | Role routing/API review | Complete | Original project scope includes partial capabilities noted above. |
| M2-01 | Configure PostgreSQL and SQLAlchemy. | `backend/app/db/`; models and SQL scripts | PostgreSQL verification recorded; tests use isolated SQLite | Complete | No migration framework/ledger. |
| M2-02 | Add user and role models. | `backend/app/models/user.py`; schemas | Backend suite | Complete | None identified. |
| M2-03 | Implement JWT registration and login. | `backend/app/api/auth.py`; `backend/app/core/security.py`; `frontend/src/pages/auth/` | 47 backend tests, 13 frontend tests, production build, and owner-confirmed integration checks; see `SYSTEM_TEST_REPORT.md` | Complete | Public registration does not include email verification or OTP. |
| M2-04 | Add protected routes and role authorization. | `backend/app/api/auth.py`; `frontend/src/components/auth/ProtectedRoute.jsx` | Backend authorization tests and role-workspace browser checks | Complete | UI guards are not a substitute for backend checks; backend checks are present. |
| M2-05 | Create startup, investor, and admin experiences. | `frontend/src/pages/`; shared layout | Frontend suite/build; recorded three-role browser verification | Complete | One unused Stage 1 fallback component remains, not linked by current role routes. |
| M3-01 | Implement startup profiles. | `backend/app/api/startups.py`; `models/startup.py`; `schemas/startup.py`; startup pages | Backend suite and recorded profile regression | Complete | None identified. |
| M3-02 | Implement investor profiles. | `backend/app/api/investors.py`; `models/investor.py`; `schemas/investor.py`; investor pages | Backend suite and recorded profile regression | Complete | None identified. |
| M3-03 | Add profile validation and update flows. | Profile schemas, APIs, and pages | Backend schema/API tests; frontend tests | Complete | Some browser form interaction evidence remains manual. |
| M3-04 | Add profile listing and retrieval APIs. | Startup/investor discovery and profile routes; admin profile routes | Backend suite; recorded discovery checks | Complete | Candidate listings intentionally filter active/discoverable users. |
| M4-01 | Configure ChromaDB. | `backend/app/vector/chroma_client.py`; `backend/app/core/config.py` | Persistent reopen/reconciliation results | Complete | Local persistent filesystem; no multi-instance design. |
| M4-02 | Integrate Sentence Transformers. | `backend/app/services/semantic_matching.py` | Real local model evaluation and semantic smoke test | Complete | Requires available model files and local compute. |
| M4-03 | Generate embeddings for profiles. | `backend/app/vector/synchronization.py`; profile create/update routes | Reconciliation/persistence tests and recorded 5/5 vector verification | Complete | Vector generation may be unavailable if local model loading fails. |
| M4-04 | Implement semantic candidate retrieval. | `backend/app/services/matching.py`; role match APIs | Source inspection and v2 evaluation | Partial | PostgreSQL enumerates candidates; embeddings contribute to ranking and Chroma only reuses candidate vectors. |
| M5-01 | Integrate Gemini API. | `backend/app/services/gemini_explanations.py`; backend settings | Prior real synthetic smoke test and mocked tests | Complete | Optional and externally processed; account/model availability varies. |
| M5-02 | Generate match explanations and summaries. | Explanation service and role endpoints; match details dialog | Prior real inference; response validation/fallback tests | Complete | Explanation is not investment advice and does not change ranking. |
| M5-03 | Combine vector retrieval with scoring rules. | Hybrid matching service and structured scoring | Synthetic v2 comparison using real model | Partial | No vector-retrieval stage exists; semantic score and structured scores are combined over SQL-selected candidates. |
| M5-04 | Add match status and feedback support. | Connection and feedback API/models/pages | Backend suite; API concurrency verification recorded | Complete | Feedback is stored but does not adapt scoring. |
| M6-01 | Add admin dashboards. | Admin dashboard API and page | Backend suite; recorded admin checks | Complete | Dashboard provides counts, not operational analytics. |
| M6-02 | Add user moderation controls. | Admin activate/deactivate APIs and UI | Backend authorization tests and recorded admin checks | Partial | Account status controls exist; content moderation is not implemented. |
| M6-03 | Add platform monitoring and configuration. | `/health`, `/db-check`, vector diagnostics, settings | Source review and recorded diagnostics | Partial | No production metrics, alerting, or general configuration UI. |
| M6-04 | Add audit and reporting support. | Dashboard counts and feedback/notification records | Backend suite and schema review | Partial | No immutable audit log or report export. |
| M7-01 | Add frontend component tests. | `frontend/src/**` and `frontend/tests/` | 8 frontend tests and build | Complete | No standalone accessibility scanner result. |
| M7-02 | Add backend unit and API tests. | `backend/tests/` | 43 backend tests | Complete | Not a production load or broad external integration test. |
| M7-03 | Validate authentication and authorization. | Auth/role tests and route dependencies | Backend suite, browser role checks, and owner-confirmed registration/login integration checks; see `SYSTEM_TEST_REPORT.md` | Complete | Production abuse controls remain future work. |
| M7-04 | Test database and vector workflows. | Interaction/matching/vector tests | Isolated SQLite/API tests; temporary Chroma persistence tests; prior PostgreSQL concurrency and vector reconciliation | Complete | Full live PostgreSQL/Chroma regression is not rerun by the Stage 7 unit suite. |
| M8-01 | Configure production environment variables. | Environment examples and deployment guide | Source/configuration review | Partial | Production CORS and deployment secret store are not implemented. |
| M8-02 | Build and deploy the frontend. | Vite build output and `docs/deployment/` | Production build passed | Partial | Build is verified; no public hosting/deployment was performed. |
| M8-03 | Configure PostgreSQL and persistent ChromaDB storage. | SQLAlchemy config; Chroma settings and directory | Existing local PostgreSQL/Chroma checks recorded | Partial | Production-managed durable services and recovery drills are not configured. |
| M8-04 | Configure deployment. | `docs/deployment/DEPLOYMENT_READINESS.md` | Documentation/source review | Not completed | Deployment remains intentionally out of scope; no provider or public service was selected. |

## Actual incomplete requirements and placeholders

1. The original “vector-based retrieval” requirement is not implemented as
   nearest-neighbor candidate retrieval. PostgreSQL determines the candidate
   set; Chroma stores/reuses candidate embeddings.
2. Admin controls cover user activation/deactivation and selected
   operations—not content moderation, audit logging, report exports, or general
   configuration.
3. Deployment, production CORS, production secrets, rate limiting, and
   operations/observability are not configured.
4. `frontend/src/pages/WorkspacePage.jsx` retains the initial Stage 1
   foundation/placeholder UI. Every currently configured role navigation path
   maps to an implemented page, so this fallback is presently unused.

## Public account registration implementation

The public `/register` page uses the existing `POST /api/auth/register`
endpoint, which accepts `full_name`, `email`, `password`, and the literal role
`startup` or `investor`; it returns `201 Created` with a user response and does
not issue a JWT. Confirmation is checked in the browser and is not sent to the
API. Successful creation returns the user to `/login`; authentication,
session storage, role routing, and profile creation remain on their existing
flows. Public registration continues to reject `admin`.

Isolated verification covers both roles, duplicate email, invalid email,
missing fields, backend password length, admin rejection, successful login,
JWT-backed current-user lookup, and the missing-profile response. Frontend
checks cover required fields, email format, matching confirmation, and the
Startup/Investor role allowlist. The project owner also confirmed all eight
manual registration and integration groups passed; detailed results and
automated release checks are recorded in
[`SYSTEM_TEST_REPORT.md`](SYSTEM_TEST_REPORT.md). Production rate limiting,
email verification, and OTP remain outside this scope. Historical Stage 6
test and evaluation evidence is retained as recorded.

The prior Stage 6 matrix described the role trigger as an unapplied
“limitation.” The accurate current record is: the migration was prepared and
verified in an isolated PostgreSQL environment; it was not applied to the
existing live database without separate authorization and a fresh verified
backup.

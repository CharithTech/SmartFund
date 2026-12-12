# SmartFund architecture and implemented behavior

## Purpose and roles

SmartFund helps startup and investor accounts discover profiles with
complementary business and investment characteristics. It presents explainable
recommendation factors and supports user-initiated introductions. An
administrator can review accounts, activate/deactivate accounts, inspect
aggregate counts, and diagnose or reconcile the vector index.

The three workspace roles are:

- **Startup**: maintains one startup profile, selects discoverability, explores
  investors, reviews matches, requests connections, and submits feedback.
- **Investor**: maintains one investor profile, selects discoverability,
  explores startups, reviews matches, requests connections, and submits
  feedback.
- **Admin**: views users and profiles, activates/deactivates accounts, sees
  dashboard counts, and uses protected vector diagnostics/reconciliation.

The authenticated role is obtained from the current user record. Profile
visibility to other participants depends on discoverability and account
activity. Admin profile visibility is separate from participant discovery.

## Functional and non-functional requirements

The functional scope traceable to `PROJECT_SPEC.md` and `TASKS.md` includes
account authentication and role access; startup/investor profile management;
active/discoverable profile browsing; hybrid matching and factor explanations;
optional AI explanations; connection lifecycle and notifications; feedback;
and admin account/profile/vector operations. The requirements matrix records
partial items separately, including vector nearest-neighbor retrieval and
content moderation.

The original non-functional intent includes independent frontend/backend
applications, environment-based secret configuration, server-side
authorization, PostgreSQL persistence, REST/OpenAPI documentation, responsive
role-specific UI, and modular source layout. These are implemented to the
extent identified in the matrix; deployment-grade CORS/secrets, scalable
vector storage, operational monitoring, and complete accessibility evidence
remain limitations. See [requirements traceability](../testing/REQUIREMENTS_TRACEABILITY.md)
for the source requirement wording and its status.

## Runtime architecture

The frontend is a React single-page application using React Router. `AuthContext`
restores the bearer token and loads `/api/auth/me`; `ProtectedRoute` restricts
workspace routes by role. `AppShell` composes the shared sidebar/header and
role-specific page. The shared header displays the signed-in role only.
`apiClient` sends JSON and the bearer token to the configured API base URL.

FastAPI exposes independent routers for authentication, startups, investors,
administration, connections, feedback, and notifications. SQLAlchemy sessions
connect the routers/services to PostgreSQL. Pydantic schemas validate input and
shape responses. PostgreSQL is authoritative for identities, profiles,
eligibility, connection state, feedback, and notifications.

The matching service enumerates eligible counterpart profiles in PostgreSQL.
It combines structured factors with normalized local Sentence Transformer
embeddings. ChromaDB persistently stores/reuses candidate embeddings; it is not
the current authority for candidate discovery and is not queried for nearest
neighbors by the matching API.

AI Match Insights are generated only on an explicit explanation request. The
backend sends a reduced, allowlisted evidence payload to the optional Gemini
provider. If the provider is disabled, unconfigured, unavailable, or produces
invalid output, the API returns a deterministic factor-based explanation.
Neither Gemini output nor recommendation feedback changes matching scores.

See the [system architecture diagram](../diagrams/system-architecture.mmd).

## Frontend architecture

| Concern | Implementation |
|---|---|
| Routing | `frontend/src/App.jsx`, `utils/navigation.js` |
| Authentication/session state | `auth/AuthContext.jsx`, `services/authService.js`, `services/tokenStorage.js` |
| Role route guard | `components/auth/ProtectedRoute.jsx` |
| Shared shell | `components/layout/AppShell.jsx`, `Sidebar.jsx`, `WorkspaceHeader.jsx` |
| Startup workspace | `pages/startup/` |
| Investor workspace | `pages/investor/` |
| Admin workspace | `pages/admin/` |
| Discovery/matches | `components/matches/`, role-specific discovery and match pages |
| Connections | `components/connections/`, role-specific connection pages |
| HTTP transport | `services/apiClient.js` |
| Styling | Tailwind/PostCSS base and utilities plus `index.css` and component CSS |

Access tokens are held in browser `sessionStorage` by the token-storage helper;
they are not persisted across browser sessions. The backend performs the
authorization check on every protected API request; a frontend route guard is
not the security boundary.

## Backend architecture

| Layer | Responsibility |
|---|---|
| `app/main.py` | FastAPI app, development CORS, lifespan currency-column check, router mounting |
| `app/api/` | HTTP endpoints, role checks, requester/candidate filtering, transactions |
| `app/core/` | Environment-backed settings, password hashing, JWT creation/validation |
| `app/db/` | SQLAlchemy engine, session dependency, compatibility currency-column check |
| `app/models/` | SQLAlchemy table mappings and ORM relationships |
| `app/schemas/` | Pydantic request/response validation and serialization |
| `app/services/` | Structured/hybrid scoring, semantic text preparation, explanation generation, interaction helpers |
| `app/vector/` | Persistent Chroma client, embedding cache, profile synchronization/reconciliation |
| `migrations/` | Explicit PostgreSQL SQL migrations |
| `tests/` | Unit, API, metric, vector-persistence, and provider-safeguard tests |

The service is synchronous FastAPI/SQLAlchemy. The Chroma client manager is
process-local and uses a local persistent client; the repository does not
provide a distributed vector service or cross-process coordination.

## Authentication and authorization

`POST /api/auth/register` accepts only `startup` or `investor` as the public
registration role. It hashes the password using Passlib's `bcrypt_sha256`
scheme. Account creation and profile creation are separate operations. Admin
accounts are not publicly self-registered.

`POST /api/auth/login` verifies the password and returns an HS256 JWT with the
user ID as its subject and a configurable expiration (30 minutes by default).
`GET /api/auth/me` validates the token and retrieves the active user. Backend
dependencies enforce role restrictions and active-account state on protected
routes. Admin routers require the admin role; startup and investor routers
require their corresponding role.

## Database model

The application maps six tables:

- `users`: account identity, password hash, role, activity state, timestamp.
- `startup_profiles`: one-to-one startup profile; business, stage, location,
  revenue/funding fields, currency verification, discoverability, timestamps.
- `investor_profiles`: one-to-one investor profile; type, description,
  preferences, financial bounds/currencies, discoverability, timestamps.
- `connections`: startup/investor user IDs, initiator, status, message and
  lifecycle timestamps.
- `recommendation_feedback`: one requester/candidate pair, value, reason,
  comment, scoring version and timestamps.
- `notifications`: recipient, optional actor/connection, type, content, read
  state and timestamp.

Important database integrity includes unique user emails, unique profile
ownership, checks on roles/types/statuses, a partial unique index preventing
more than one active (`pending` or `accepted`) relationship per pair, and
foreign-key behavior. The separately versioned connection-role trigger also
checks that the referenced accounts have the expected startup/investor roles
and blocks role changes while connections exist. It was validated in an
isolated PostgreSQL database and must not be assumed applied to an existing
database.

The full field-level inventory and migration notes are in
[API and data inventory](API_AND_DATA.md); the editable ER diagram is
[database-er.mmd](../diagrams/database-er.mmd).

## Hybrid matching

### Input text and embeddings

Startup text is assembled from industry, description, business model, funding
stage, and traction. Investor text uses investor type, description, preferred
sectors, preferred stages, and preferred geography. Empty fields are omitted.
`sentence-transformers/all-MiniLM-L6-v2` produces normalized 384-dimensional
vectors; model input is limited to 3,000 characters.

The requester vector is computed for matching. A candidate vector is retrieved
from ChromaDB when its model, text-preparation version, and SHA-256 content
fingerprint match; otherwise it is recomputed and upserted. The collection
stores vector data and metadata, not the original profile text as a Chroma
document. Startup and investor profiles use separate versioned collections.

### Production scoring

Structured factor weights are sector 25, funding stage 20, financial 20, and
geography 10. Semantic similarity has weight 25. Structured factor functions
return a normalized score in `[0,1]`, or unknown (`None`) when the field or
verified evidence is insufficient. Financial comparison is only scored when
currency is verified as INR; partial funding coverage can receive a fractional
score.

For the available factors:

```text
compatibility = 100 * sum(weight * score) / sum(known weights)
evidence coverage = 100 * sum(known weights) / sum(all weights)
ranking score = compatibility * evidence coverage / 100
```

The API sorts by rounded ranking score descending, compatibility descending
(unknown after known), evidence coverage descending, then candidate profile ID
ascending. It paginates after ranking. When semantic inference is unavailable,
the response identifies `structured_only` mode; structured weights are not
rescaled to pretend the semantic factor exists. The exact scoring implementation
is `backend/app/services/matching.py` and
`backend/app/services/structured_matching.py`.

### Eligibility and synchronization

Candidate selection is an SQL query for opposite-role profiles that are
discoverable and whose user is active and has the expected role. This filter is
applied independently of the vector store, so stale/ineligible vectors cannot
make a profile discoverable. New and updated profiles synchronize their vector;
admin deactivation also synchronizes it. Admin reconciliation reindexes missing
or stale eligible embeddings and removes confirmed ineligible/orphan vectors.
It does not modify PostgreSQL profile records.

## AI Match Insights

The optional provider is disabled by default. The explanation endpoint sends
the provider only the requester/candidate role names, up to five allowlisted
factor identifiers/statuses/scores, and evidence coverage. It does not send
names, contact details, profile descriptions, funding narratives, or the
original profile text in the explanation payload. The provider response is
validated against a Pydantic schema with bounded fields and factor checks.

Successful provider responses are labeled `gemini`; deterministic fallback
responses are labeled `deterministic`. The frontend distinguishes the sources
and includes an external-processing disclosure. A local bounded cache has a
maximum of 64 entries and 15-minute TTL; it is in-process only.

## Connection and feedback workflows

Only active startup/investor users with a profile can create/manage connections.
The requester and target must have opposite roles, and the target must be an
active, discoverable profile. The lifecycle is `pending` to `accepted` or
`declined`; a sender can withdraw a pending request, and either participant can
disconnect an accepted relationship. Transitions lock the relationship row,
check participant/initiator authorization, and commit notifications in the same
transaction.

Feedback is upserted by requester/candidate pair. It records a helpfulness
choice, optional reason/comment, and scoring version. Feedback is not currently
used to train or alter ranking. Notification records and APIs remain available;
the shared header intentionally has no notification control.

## Privacy and security boundaries

- Passwords are stored as hashes; responses exclude the stored hash.
- JWTs are signed with a backend-only secret and validated server-side.
- Candidate eligibility and participant authorization are enforced in APIs and
  PostgreSQL constraints.
- Semantic embedding generation is local; vectors and profile-derived
  fingerprints are persisted in local ChromaDB.
- Gemini is opt-in. The explicit explanation request discloses external
  processing and transmits reduced factor evidence.
- `.env`, ChromaDB, and backup paths are ignored by Git. Git ignore rules do not
  prevent OneDrive synchronization.
- Current CORS origins are development-only and hardcoded; production requires
  an explicit origin configuration change.

## Known limitations

1. **No Chroma nearest-neighbor candidate retrieval.** PostgreSQL enumerates
   eligible candidates and the service scores each one; Chroma supplies
   persistent candidate embedding reuse. The original project specification's
   “vector-based retrieval” wording is therefore only partially met.
2. **Synthetic evaluation only.** Ten authored requester scenarios and 100
   synthetic candidates support deterministic comparison, not real-world
   accuracy or general superiority claims.
3. **Public registration scope.** The frontend supports Startup and Investor
   sign-up at `/register`; profile creation remains a separate step, and Admin
   accounts must be provisioned outside public self-registration. Email
   verification, OTP, and production abuse controls are future enhancements.
4. **Limited admin operations.** Admins can view profiles, activate/deactivate
   users, inspect summary counts, and reconcile vectors; there is no separate
   content-moderation, audit-log, or full platform-configuration workflow.
5. **No production deployment.** CORS is local-only, secrets/storage require
   deployment-specific controls, and no hosting target or production
   observability setup is configured.
6. **Local vector-store scaling.** Persistent ChromaDB is a local filesystem
   dependency and its client/cache are process-local; multi-instance
   consistency and horizontal scaling are not provided.
7. **Accessibility evidence is incomplete.** Responsive/browser checks and
   keyboard-focused checks are recorded, but automated screen-reader and full
   contrast audits are not.
8. **Database migration management is manual.** SQL scripts exist, but no
   migration framework/ledger is configured. The role-trigger migration is not
   applied to an existing database without explicit approval and a verified
   backup.

## Source-derived diagrams

Editable diagrams in [the diagrams folder](../diagrams/README.md) cover the
application architecture, roles, relational entities, classes, authentication,
matching, AI explanations, connection lifecycle, data flows, and deployment.

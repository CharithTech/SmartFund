# Deployment readiness and local-storage privacy

## Classification

SmartFund is prepared for local development and a controlled local
demonstration. It is **not deployed and is not production-ready without the
hardening actions below**. No hosting provider, public deployment, paid
services, managed database, TLS endpoint, or production secret store is
configured by this repository.

## Configuration and secrets

Use backend-only environment configuration. `backend/.env.example` contains
placeholders; do not copy it unchanged into production. Required or relevant
settings include:

| Setting | Purpose | Production action |
|---|---|---|
| `DATABASE_URL` | SQLAlchemy PostgreSQL connection | Use a restricted application DB role, TLS for remote connections, and a private network. |
| `SECRET_KEY` | JWT signing secret | Generate a unique cryptographically random value of at least 32 characters; store in a secret manager, not source or image. |
| `ALGORITHM` | JWT algorithm | Keep a reviewed algorithm; do not accept algorithm values from tokens. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Token expiry | Choose a risk-appropriate short lifetime and document renewal/re-authentication behavior. |
| `ENVIRONMENT` | Environment label | Set to the deployment environment; verify the app consumes the value as expected. |
| `CHROMA_ENABLED` | Enables local Chroma client | Enable only when the configured persistent directory is writable and durable. |
| `CHROMA_PERSIST_DIRECTORY` | Vector-store location | Use durable, access-controlled storage; back it up consistently with database records. |
| `GEMINI_ENABLED` | Opts into external explanation inference | Leave off unless explicitly approved and provider access is verified. |
| `GEMINI_API_KEY` | Backend provider credential | Keep server-side only, rotate securely, and never expose via frontend `VITE_` variables. |
| `GEMINI_MODEL` | Provider model ID | Validate account/region access before enabling; no paid billing should be activated solely by this preparation. |
| `GEMINI_TIMEOUT_SECONDS` | Provider request timeout | Set a bounded operational timeout and monitor fallback rates. |

The code requires `SECRET_KEY` to be at least 32 characters. The API key is
reported only as a configured boolean in admin diagnostics; do not add secret
values to health checks, logs, screenshots, support bundles, or documentation.
If the credential-like value previously present in the environment example
was a real key, rotate it; the value is intentionally not repeated here.

The repository does not currently have a configurable production CORS-origin
setting. `backend/app/main.py` allows only the two local Vite development
origins and enables credentials. Before deployment, replace this with an
explicit allowlist containing the real frontend origin(s); do not use
`*` with credentials. This requires an intentional code/configuration change
not made as part of documentation preparation.

## Transport and application security

- Terminate HTTPS at the public edge and use HTTPS for browser-to-API traffic.
- Use TLS and least-privilege credentials for remote PostgreSQL connections.
- Restrict database and vector-storage network/filesystem access to the backend.
- Keep JWT secrets, DB passwords, and Gemini keys out of browser bundles and
  frontend environment variables.
- Review the use of `sessionStorage` bearer tokens against the deployment
  threat model; protect against XSS and keep UI dependencies patched.
- Review public `/docs`, `/openapi.json`, `/health`, and `/db-check` exposure.
  FastAPI documentation is enabled by default; deployment access policy is not
  configured in this repository.
- Add deployment-specific rate limits, monitoring, log retention, alerting,
  and abuse controls before public use; no rate-limiting or production
  observability layer is configured here.
- Ensure application, reverse-proxy, and provider logs omit credentials and
  avoid unnecessary private profile payloads. A source scan found no explicit
  app-level `print`/logger calls that emit profile or credential values; this
  does not verify external server/access logs.

## PostgreSQL and migrations

1. Create a dedicated database and least-privilege application role; do not
   point the app at an unknown or valuable database.
2. Take a fresh backup and verify that it can be restored before schema changes.
3. Initialize a new isolated schema deliberately with the documented
   `backend/create_tables.py` command or apply the project SQL migrations using
   an operator-reviewed order.
4. Review `20261204_add_currency_metadata.sql` and
   `20261206_add_platform_interactions.sql` against the target schema.
5. The connection-role trigger migration,
   `20261206_harden_connection_participant_roles.sql`, passed isolated
   PostgreSQL verification but was not applied to the existing live database
   in the recorded Stage 6 work. Apply to a target only after a fresh verified
   backup, staged validation, and explicit database-owner approval.

There is no Alembic version table or automatic migration runner. The app
lifespan includes a compatibility check for currency columns, but it does not
replace a reviewed migration process. The application must not run with a
database role that can perform unrestricted schema changes in production.

## ChromaDB and model files

The default local path `./chroma` resolves to `backend/chroma/` when launched
from `backend/`. This is a persistent local filesystem store containing
profile-derived embeddings and metadata. Treat it as sensitive derived data:
vectors can encode information from private profile text even though the
application stores no raw profile text as a Chroma document.

The current client manager and embedding cache are process-local. Do not run
multiple backend replicas against one local Chroma directory without a
supported concurrency design. Ensure durable disk, restrictive permissions,
capacity monitoring, tested backup/restore, and matching model/version
metadata. PostgreSQL remains the source of candidate eligibility.

Sentence Transformer model weights must be available locally at runtime or
retrieved through an approved controlled process. Verify license, model
integrity, disk availability, and offline behavior for the chosen deployment.

## Optional Gemini provider

Gemini is disabled by default. It is an external processor used only on an
explicit explanation request. The payload is reduced to roles and allowlisted
factor IDs/statuses/scores plus evidence coverage; names, email, descriptions,
and raw profile text are not included. The UI includes an external-processing
disclosure, and deterministic explanations remain available as fallback.

Before enabling it in production, perform privacy/legal review, confirm the
provider model is supported for the account and region, set provider-side
retention/access controls as appropriate, and verify costs/quotas. This
documentation does not authorize paid billing.

## Build, backup, and recovery

- Build the frontend with `npm ci` and `npm run build`; serve the generated
  static `frontend/dist` behind HTTPS from a hosting environment chosen by the
  project owner.
- Run FastAPI/Uvicorn as a managed production process with explicit settings,
  restart policy, resource limits, and restricted network access.
- Back up PostgreSQL and the Chroma persistence directory. They represent
  related profile/vector state; document restore ordering and run restore
  drills. Do not assume vectors can be recreated if the model is unavailable.
- Encrypt backups, control access, define retention and deletion policies, and
  keep backups outside source control and outside uncontrolled synchronization.
- Do not move or delete the current local database, backups, environment files,
  or vector data as part of this preparation.

## OneDrive synchronization risk

The workspace is currently under OneDrive. Git ignore rules do **not** prevent
OneDrive from syncing local files. `.env` files may contain database/JWT/provider
secrets; `database_backups/` may contain identifiable account/profile data;
`backend/chroma/` contains derived profile embeddings. If OneDrive synchronizes
these paths, copies may be uploaded to the account's cloud, device backups, or
shared sync locations according to its settings.

Do not move or delete these files without authorization. The owner should
review OneDrive sharing, retention, device security, and sync scope, and choose
an approved local-only/controlled location or encryption approach for secrets
and sensitive backups before production use.

## Readiness checklist

- [ ] Production CORS allowlist is implemented and tested.
- [ ] HTTPS and secure network paths to PostgreSQL are configured.
- [ ] Fresh JWT secret and DB credentials are held in a secret store.
- [ ] Database schema/migrations are backed up, staged, and version-tracked.
- [ ] Connection-role trigger migration decision is approved and recorded.
- [ ] Chroma storage is durable, protected, backed up, and restore-tested.
- [ ] Gemini privacy, model access, and billing controls are reviewed before opt-in.
- [ ] Public API docs/health endpoint policy, rate limiting, and observability are set.
- [ ] OneDrive/local storage exposure has been reviewed.
- [ ] Production build and end-to-end checks run against a non-production environment.

## Local commands

See the [README setup](../../README.md#local-setup). These commands are for a
deliberately selected local database only; do not run migration or seed/reset
scripts against production or an unverified target.

# API and data inventory

The API is mounted by `backend/app/main.py`; endpoint schemas are defined under
`backend/app/schemas/`. All listed endpoints except `/`, `/health`, `/db-check`,
and registration/login require a bearer token. Role-specific routes enforce
the caller's role in the backend. `PATCH` connection operations require the
participant and the permitted sender/recipient state.

## API endpoints

| Method | Path | Authorization | Purpose |
|---|---|---|---|
| `GET` | `/` | Public | API availability message |
| `GET` | `/health` | Public | Process health response |
| `GET` | `/db-check` | Public | Executes a basic database connectivity query |
| `POST` | `/api/auth/register` | Public; startup/investor roles only | Create a user account |
| `POST` | `/api/auth/login` | Public | Verify credentials and issue JWT |
| `GET` | `/api/auth/me` | Authenticated | Return the active caller identity/role |
| `GET` | `/api/startups/investors` | Startup | List active, discoverable investor profiles |
| `POST` | `/api/startups/profile` | Startup | Create the caller's profile |
| `GET` | `/api/startups/profile` | Startup | Read the caller's profile |
| `PUT` | `/api/startups/profile` | Startup | Update the caller's profile |
| `GET` | `/api/startups/matches` | Startup | Ranked investor recommendations; `limit`/`offset` |
| `POST` | `/api/startups/matches/{candidate_id}/explanation` | Startup | Generate AI or deterministic explanation |
| `GET` | `/api/investors/startups` | Investor | List active, discoverable startup profiles |
| `POST` | `/api/investors/profile` | Investor | Create the caller's profile |
| `GET` | `/api/investors/profile` | Investor | Read the caller's profile |
| `PUT` | `/api/investors/profile` | Investor | Update the caller's profile |
| `GET` | `/api/investors/matches` | Investor | Ranked startup recommendations; `limit`/`offset` |
| `POST` | `/api/investors/matches/{candidate_id}/explanation` | Investor | Generate AI or deterministic explanation |
| `POST` | `/api/connections` | Active startup/investor with profile | Create a pending connection |
| `GET` | `/api/connections/incoming` | Active startup/investor | List incoming pending requests |
| `GET` | `/api/connections/outgoing` | Active startup/investor | List outgoing pending requests |
| `GET` | `/api/connections/accepted` | Active startup/investor | List accepted relationships |
| `GET` | `/api/connections/status` | Active startup/investor | Check state for candidate profile IDs |
| `GET` | `/api/connections/{connection_id}` | Participant | Read one relationship |
| `PATCH` | `/api/connections/{connection_id}/accept` | Recipient | Accept a pending request |
| `PATCH` | `/api/connections/{connection_id}/decline` | Recipient | Decline a pending request |
| `PATCH` | `/api/connections/{connection_id}/withdraw` | Sender | Withdraw a pending request |
| `PATCH` | `/api/connections/{connection_id}/disconnect` | Either participant | Disconnect an accepted relationship |
| `PUT` | `/api/matches/{candidate_id}/feedback` | Active startup/investor | Create or update match feedback |
| `GET` | `/api/matches/{candidate_id}/feedback` | Authenticated | Read this caller's feedback for a candidate |
| `GET` | `/api/notifications` | Authenticated | List notifications for the caller |
| `PATCH` | `/api/notifications/{notification_id}/read` | Recipient | Mark one notification read |
| `PATCH` | `/api/notifications/read-all` | Authenticated | Mark caller's notifications read |
| `GET` | `/api/admin/users` | Admin | List user accounts |
| `PATCH` | `/api/admin/users/{user_id}/deactivate` | Admin | Deactivate another account |
| `PATCH` | `/api/admin/users/{user_id}/activate` | Admin | Activate an account |
| `GET` | `/api/admin/startups` | Admin | List startup profiles |
| `GET` | `/api/admin/investors` | Admin | List investor profiles |
| `GET` | `/api/admin/vector/diagnostics` | Admin | Report Chroma availability/counts/model and provider configured state |
| `POST` | `/api/admin/vector/reconcile` | Admin | Reconcile eligible profile embeddings |
| `GET` | `/api/admin/dashboard/stats` | Admin | Aggregate user/profile counts |

Match pagination defaults to 20 and is bounded to 100 per request. Connection
lists default to 20 and are bounded to 100. The connection status endpoint
requires `candidate_role` and limits repeated `candidate_ids` values to 100.
Feedback reads require a `candidate_role` query parameter.

## Database entities and fields

Field types are summarized for documentation; use the SQLAlchemy mappings and
migrations as the schema authority.

### `users`

`id` primary key; `full_name`; unique indexed `email`; `hashed_password`;
`role` (`startup`, `investor`, `admin`); `is_active`; `created_at`.
Role values are checked. Public registration accepts startup/investor only.

### `startup_profiles`

`id`; unique `user_id` foreign key; `startup_name`; `description`; `industry`;
optional `business_model`, `founded_year`, `location`; `funding_stage`;
optional `funding_required` and `funding_required_currency`; optional
`annual_revenue` and `annual_revenue_currency`; optional `traction_details`,
`website`; `is_discoverable`; `created_at`; `updated_at`.

### `investor_profiles`

`id`; unique `user_id` foreign key; `investor_name`; checked `investor_type`
(`Angel`, `VC`, `Corporate VC`); `description`; optional `preferred_sectors`,
`preferred_stages`; optional `min_investment`/`max_investment` and their
currency fields; optional `preferred_geography`, `portfolio_companies`,
`website`; `is_discoverable`; `created_at`; `updated_at`.

### `connections`

`id`; `startup_user_id`, `investor_user_id`, `initiated_by_user_id` foreign
keys; checked `status`; optional request message; `created_at`, `updated_at`,
optional `responded_at`, `disconnected_at`. A check prevents same-user
participants and requires the initiator to be a participant. A partial unique
index allows only one pending/accepted pair. The role-trigger migration adds
cross-table role validation and prevents account role changes while a
connection exists.

### `recommendation_feedback`

`id`; `requester_user_id` and `candidate_user_id` foreign keys;
`candidate_profile_id` (integer, not a profile-table foreign key);
`feedback_value` (`helpful`, `not_helpful`); optional enumerated `reason` and
`comment`; `scoring_version`; `created_at`; `updated_at`. Requester/candidate
is unique.

### `notifications`

`id`; recipient user foreign key; optional actor and connection foreign keys;
checked notification `type`; `title`; `message`; `is_read`; `created_at`.
Notification creation and connection state changes share a PostgreSQL
transaction.

The profile currency migration adds four nullable three-character currency
columns. Existing legacy amounts without a verified currency remain
unverified; matching does not infer a conversion.

## Configuration and persistence

The backend reads `DATABASE_URL`, `SECRET_KEY`, token expiry/algorithm, Chroma
settings, and optional Gemini settings from the backend environment file.
`database.py` explicitly loads `backend/.env`; launch commands should run from
the backend directory so Pydantic's `.env` setting resolves consistently.

`CHROMA_PERSIST_DIRECTORY=./chroma` resolves relative to the backend working
directory in the documented local setup. Chroma collections are
`smartfund_startups_v1` and `smartfund_investors_v1`. Each vector stores its
profile ID/type, model, content fingerprint, and text-preparation version.

Gemini diagnostics return whether a key is configured and the configured model
identifier, never the API key. Real provider availability depends on current
account/model access; deterministic output remains the fallback.

## Migration and bootstrap notes

- `backend/create_tables.py` invokes SQLAlchemy `Base.metadata.create_all` and
  legacy-column checks. It is an explicit operator command, not API startup.
- `backend/migrations/20261204_add_currency_metadata.sql` adds the currency
  fields.
- `backend/migrations/20261206_add_platform_interactions.sql` creates the
  connection, feedback, and notification tables and constraints.
- `backend/migrations/20261206_harden_connection_participant_roles.sql` adds
  role-validation triggers. It has been verified in isolated PostgreSQL but
  was not applied to the existing live database in the recorded Stage 6 work.
- There is no Alembic migration history/ledger. Record migration application
  externally and take a verified backup before applying schema changes to
  valuable data.

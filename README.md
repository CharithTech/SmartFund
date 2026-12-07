# SmartFund — AI-Powered Startup–Investor Matching Platform

SmartFund is a role-based platform that helps startups discover investors and
helps investors find startups whose business and funding profiles align. It
combines explainable structured compatibility with local semantic embeddings,
then supports profile discovery, recommendations, introductions, and
administrator oversight.

The project is prepared for local development and demonstration. It is not a
production deployment, and its recommendation evaluation uses synthetic
profiles only. See [screenshot guidance](docs/screenshots/README.md) for the
documentation asset policy.

## The problem

Finding a suitable startup–investor connection is difficult when profiles are
spread across sources and discovery depends on broad categories or manual
search. A promising narrative can also obscure a mismatch in sector, funding
stage, investment range, or geography.

## The solution

SmartFund brings startup and investor profiles into one application and ranks
eligible counterpart profiles using both structured business-fit factors and
semantic similarity. Factor-level explanations and evidence coverage make
recommendations easier to inspect. Users decide whether to contact a match;
the platform does not provide investment advice.

## Features

- Separate, role-protected Admin, Startup, and Investor workspaces.
- Startup and investor profile creation, editing, and discoverability controls.
- Eligible-profile discovery and paginated, explainable recommendations.
- Hybrid structured and semantic scoring, with a structured-only fallback.
- Connection requests, lifecycle management, notifications, and recommendation
  feedback.
- Persistent reuse of candidate embeddings through a local ChromaDB store.
- Optional AI Match Insights; deterministic explanations are available without
  an external AI service.
- Administrator account/profile oversight, dashboard statistics, and vector
  diagnostics/reconciliation.

### Role capabilities

| Role | Capabilities |
|---|---|
| **Startup** | Maintain a startup profile; choose discoverability; explore investors; review match factors; request, manage, and withdraw connections; submit feedback. |
| **Investor** | Maintain an investor profile; choose discoverability; explore startups; review match factors; manage connection requests; submit feedback. |
| **Admin** | Review users and profiles; view platform counts; activate/deactivate accounts; inspect and reconcile the local vector index. |

## Technology

| Area | Technologies |
|---|---|
| Frontend | React 18.3.1, React Router 7.18.7, Vite 6.4.6, Tailwind CSS 3.4.19 |
| Backend | Python 3.13.14, FastAPI 0.115.6, Uvicorn 0.34.0 |
| Validation/configuration | Pydantic 2.14.4, pydantic-settings 2.7.0 |
| Relational database | PostgreSQL 19 (version recorded in the system test report), SQLAlchemy 2.0.36, psycopg2-binary 2.9.10 |
| Semantic matching | Sentence Transformers 5.1.2, `sentence-transformers/all-MiniLM-L6-v2` |
| Vector persistence | ChromaDB 1.5.9 |
| Authentication | JWT (`python-jose`), Passlib `bcrypt_sha256` password hashing |
| Optional AI explanations | Google Gemini through `google-genai` 3.7.0; disabled by default |

The Python version shown is the verified local interpreter; Node.js 22.18.0
and npm 11.13.0 were also used locally. PostgreSQL 19 is the version recorded
for prior isolated database testing. The current setup does not declare a
formal multi-version support matrix; these versions are the closest
reproducibility target.

## System architecture

```text
Browser (React / Vite)
        │ JSON + bearer JWT
        ▼
FastAPI routers ── services ── SQLAlchemy ── PostgreSQL
        │
        ├── local Sentence Transformer inference
        ├── persistent ChromaDB candidate-embedding reuse
        └── optional Gemini explanation request
```

PostgreSQL is the source of truth for users, profiles, candidate eligibility,
connections, feedback, and notifications. The matching API enumerates eligible
counterpart profiles from PostgreSQL; ChromaDB reuses candidate embeddings and
is **not** currently used for nearest-neighbor candidate retrieval. Optional
external AI is called only for an explicitly requested explanation and
receives reduced, allowlisted match evidence.

See the [architecture overview](docs/architecture/OVERVIEW.md),
[API and data inventory](docs/architecture/API_AND_DATA.md), and
[editable diagram index](docs/diagrams/README.md).

## Repository structure

```text
.
├── backend/
│   ├── app/
│   │   ├── api/             FastAPI endpoints and role authorization
│   │   ├── core/            Settings, password hashing, and JWT helpers
│   │   ├── db/              SQLAlchemy engine and session dependency
│   │   ├── models/          Relational entities
│   │   ├── schemas/         Request/response validation
│   │   ├── services/        Matching, explanations, and interactions
│   │   └── vector/          ChromaDB client and embedding synchronization
│   ├── migrations/          Ordered PostgreSQL SQL migrations
│   ├── scripts/             Reproducible matching evaluation
│   ├── tests/               Backend unit and API tests
│   ├── create_admin.py      Interactive, password-prompted admin creation
│   ├── create_tables.py     Initial ORM schema creation and compatibility columns
│   └── requirements.txt     Pinned backend dependencies
├── frontend/
│   ├── src/auth/            Authentication context and route guards
│   ├── src/components/      Shared layout, matches, and connections
│   ├── src/pages/           Sign-in and role-specific workspaces
│   ├── src/services/        API and token-storage helpers
│   ├── tests/               Frontend unit tests
│   ├── package.json
│   └── package-lock.json
├── docs/
│   ├── architecture/        Architecture, API, and data documentation
│   ├── demonstration/       Walk-through instructions
│   ├── deployment/          Deployment readiness and cleanup inventory
│   ├── diagrams/            12 editable Mermaid/PlantUML diagrams
│   ├── evaluation/          Version 1 and 2 synthetic data/results
│   ├── screenshots/         Screenshot publication guidance
│   └── testing/             Requirements traceability and system test report
├── PROJECT_SPEC.md
└── TASKS.md
```

Local `.env` files, virtual environments, node modules, build outputs, database
backups, and persisted ChromaDB data are intentionally excluded from Git.
Safe `.env.example` templates, migrations, tests, evaluation artifacts, and
technical documentation are retained.

## Prerequisites

For the closest match to the environment used for verification:

- Git 2.56.0 or later.
- Python 3.13.14 (Python 3.13).
- Node.js 22.18.0 (Node.js 22) and npm 11.13.0.
- PostgreSQL 19 and its `psql` command-line client. PostgreSQL 19 is the
  version recorded in the prior system-test report; the current machine does
  not have `psql` on `PATH`, so that server version could not be re-probed
  during this publication preparation.
- Internet access for the initial download of the
  `sentence-transformers/all-MiniLM-L6-v2` model, unless the model is already
  cached locally.

The backend dependency versions are pinned in
[`backend/requirements.txt`](backend/requirements.txt). Frontend dependencies
are resolved by the synchronized `frontend/package-lock.json`; use `npm ci`
for a reproducible install.

## Installation

### 1. Clone the repository

Replace `<account>` with the GitHub account or organization that hosts the
repository:

```bash
git clone https://github.com/<account>/SmartFund.git
cd SmartFund
```

The clone command is the same in Windows PowerShell, Linux, and macOS.

### 2. Create and configure the PostgreSQL database

Start PostgreSQL, then connect as a local database administrator. The following
is for a new local development database; it does not require or restore a
database backup:

```text
psql -U postgres -d postgres
CREATE ROLE smartfund_app LOGIN;
\password smartfund_app
CREATE DATABASE smartfund_db OWNER smartfund_app;
\q
```

`\password` prompts for the role password without putting it in the command
history. Use a URL-encoded password in the backend connection URL if it
contains reserved URL characters. For a managed or production database, use a
separately reviewed least-privilege role and deployment-specific TLS/network
settings.

### 3. Create and install the backend environment

**Windows PowerShell** (from the repository root):

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

If PowerShell prevents activation, either use
`.\.venv\Scripts\python.exe -m pip install -r requirements.txt` and invoke that
interpreter directly, or follow your organization's PowerShell execution
policy; do not weaken the machine-wide policy just for this project.

**Linux/macOS** (from the repository root):

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

### 4. Configure the backend environment

Keep the backend configuration server-side. Copy the safe example and edit
`DATABASE_URL` and `SECRET_KEY`:

**Windows PowerShell** (from the repository root):

```powershell
if (-not (Test-Path backend\.env)) { Copy-Item backend\.env.example backend\.env }
```

**Linux/macOS** (from the repository root):

```bash
if [ ! -f backend/.env ]; then cp backend/.env.example backend/.env; fi
```

Set `DATABASE_URL` in `backend/.env` to the database and role created above,
for example:

```dotenv
DATABASE_URL=postgresql+psycopg2://smartfund_app:<URL_ENCODED_PASSWORD>@localhost:5432/smartfund_db
```

Replace the bracketed placeholder locally; never commit `backend/.env`.
Generate a new JWT signing secret with Python:

```powershell
# Windows PowerShell, from the backend directory
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

```bash
# Linux/macOS, from the backend directory
python3 -c 'import secrets; print(secrets.token_urlsafe(48))'
```

Copy the generated value into `SECRET_KEY` in `backend/.env`. The application
requires at least 32 characters. Keep the generated value private and unique;
do not use the example placeholder.

### 5. Initialize the empty database and apply migrations in order

From the `backend` directory, with its virtual environment active and
`backend/.env` configured, create the initial schema:

```powershell
# Windows PowerShell
python create_tables.py
```

```bash
# Linux/macOS
python3 create_tables.py
```

`create_tables.py` uses SQLAlchemy `Base.metadata.create_all` for the mapped
tables and adds compatibility/discoverability/currency columns. Then apply all
three repository SQL migrations, in this exact order, to the same database.
Run each command from `backend/`; `psql` prompts for the database-role password
if it is not already configured in a local PostgreSQL password file.

**Windows PowerShell:**

```powershell
psql -h localhost -p 5432 -U smartfund_app -d smartfund_db -v ON_ERROR_STOP=1 -f .\migrations\20261204_add_currency_metadata.sql
psql -h localhost -p 5432 -U smartfund_app -d smartfund_db -v ON_ERROR_STOP=1 -f .\migrations\20261206_add_platform_interactions.sql
psql -h localhost -p 5432 -U smartfund_app -d smartfund_db -v ON_ERROR_STOP=1 -f .\migrations\20261206_harden_connection_participant_roles.sql
```

**Linux/macOS:**

```bash
psql -h localhost -p 5432 -U smartfund_app -d smartfund_db -v ON_ERROR_STOP=1 -f migrations/20261204_add_currency_metadata.sql
psql -h localhost -p 5432 -U smartfund_app -d smartfund_db -v ON_ERROR_STOP=1 -f migrations/20261206_add_platform_interactions.sql
psql -h localhost -p 5432 -U smartfund_app -d smartfund_db -v ON_ERROR_STOP=1 -f migrations/20261206_harden_connection_participant_roles.sql
```

The first migration adds currency metadata to startup and investor profiles.
The second ensures the connection, recommendation-feedback, and notification
tables and their indexes exist. The final migration installs the PostgreSQL
connection participant-role validation trigger and the trigger preventing role
changes while connection records exist. `create_all` does **not** install
these triggers; do not skip the final SQL migration. The API's startup
compatibility check is not a replacement for the migration sequence.

These commands initialize a new empty local database without the supplied
database backup or any database dump. The SQL migrations are manually managed;
the repository does not include an Alembic migration runner or migration
ledger. Do not apply this clean-install sequence blindly to a valuable or
existing database.

### 6. Provision an administrator safely

After schema creation and migrations, create an admin account interactively.
The script asks for the name, email, password, and confirmation; password input
is hidden. It does not contain a default admin credential.

**Windows PowerShell:**

```powershell
python create_admin.py
```

**Linux/macOS:**

```bash
python3 create_admin.py
```

Run this from `backend/` with the virtual environment active and configured
database selected. Public registration does not allow the `admin` role.

### 7. Optional: seed synthetic demo accounts

For a disposable local database only, the optional development seed script
creates synthetic startup/investor demo data and prompts for a password at
runtime. It does not store a default demo password in the repository. Use a
unique local-only password and do not run this against a production database.

**Windows PowerShell** (from `backend/`):

```powershell
python seed_demo_data.py
```

**Linux/macOS** (from `backend/`):

```bash
python3 seed_demo_data.py
```

The published `create_admin.py` and `seed_demo_data.py` scripts are interactive
and do not embed credentials. Fixed-account password reset utilities are
excluded from the publication inventory.

### 8. Install and configure the frontend

Open a second terminal at the repository root.

**Windows PowerShell:**

```powershell
cd frontend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm ci
```

**Linux/macOS:**

```bash
cd frontend
if [ ! -f .env ]; then cp .env.example .env; fi
npm ci
```

The safe `frontend/.env.example` configures
`VITE_API_BASE_URL=http://localhost:8000`. Change it only when the API is
served at a different local URL. Do not place PostgreSQL credentials, JWT
secrets, or an external AI API key in a `VITE_` variable: frontend values are
included in browser-accessible code.

## Run SmartFund

Start the backend from `backend/` in the first terminal:

**Windows PowerShell:**

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload
```

**Linux/macOS:**

```bash
cd backend
source .venv/bin/activate
uvicorn app.main:app --reload
```

Start the frontend from `frontend/` in the second terminal:

```bash
npm run dev
```

| Service | URL |
|---|---|
| Web application | <http://localhost:5173> |
| API root | <http://localhost:8000/> |
| Health check | <http://localhost:8000/health> |
| Swagger UI / account registration | <http://localhost:8000/docs> |
| ReDoc | <http://localhost:8000/redoc> |

## Create accounts and use the workspaces

There is **no frontend registration page** at this time. Create Startup and
Investor accounts through Swagger:

1. Open <http://localhost:8000/docs>.
2. Expand `POST /api/auth/register`, select **Try it out**, and submit a request
   with `full_name`, a valid `email`, a password of at least eight characters,
   and `role` set to either `startup` or `investor`.
3. Use the sign-in page at <http://localhost:5173> with that account.
4. Complete the corresponding Startup or Investor profile in its workspace.

Example request shape (replace every placeholder with your own local test
values):

```json
{
  "full_name": "Example Startup",
  "email": "you@example.test",
  "password": "<choose-a-unique-password>",
  "role": "startup"
}
```

Use `"role": "investor"` for an investor account. Account registration and
profile creation are separate steps. Create administrators only with
`backend/create_admin.py`.

After signing in:

- **Startup workspace:** create/update the company profile, select whether it
  is discoverable, browse investors and match factors, request connections,
  manage incoming/outgoing connections, and submit recommendation feedback.
- **Investor workspace:** create/update investor type, preferences, and
  investment-range profile details; choose discoverability; browse startups,
  review matches, respond to connection requests, and submit feedback.
- **Admin workspace:** review users and profiles, view dashboard totals, and
  activate/deactivate accounts. Vector diagnostics and reconciliation are
  available through the admin endpoints in Swagger:
  `GET /api/admin/vector/diagnostics` and
  `POST /api/admin/vector/reconcile`.

Protected API endpoints enforce roles on the backend; the frontend route guard
is not the security boundary.

## Optional AI and vector configuration

### Semantic matching and ChromaDB

The backend defaults to `CHROMA_ENABLED=true` and a local persistence directory
of `./chroma` relative to the backend working directory. The client and
role-specific collections are initialized lazily when the vector store is
first used. Candidate embeddings are persisted/reused; raw profile text is not
stored as Chroma document content. Treat the local Chroma directory as
sensitive derived profile data and keep it out of source control and backups
that are not access-controlled.

The Sentence Transformer model may need an internet connection the first time
semantic matching runs so its weights can be downloaded. If it is unavailable,
the backend can report structured-only matching. PostgreSQL remains the source
of candidate eligibility in either case. After importing or changing profiles,
an administrator may inspect the index with `GET /api/admin/vector/diagnostics`
and explicitly reconcile it with `POST /api/admin/vector/reconcile`. Do this
only against the intended local database/vector store; reconciliation can
remove stale or ineligible vectors.

### Optional external explanations

External AI is optional. The backend example has Gemini disabled by default
(`GEMINI_ENABLED=false`). Deterministic factor-based explanations remain
available without a provider key. To opt in for local testing, configure
`GEMINI_ENABLED=true`, `GEMINI_API_KEY`, and `GEMINI_MODEL` in
`backend/.env` only. The configured provider is Google Gemini
(`gemini-3.5-flash-lite` by default); confirm current account/model availability
and any applicable cost before enabling it. The API sends reduced,
allowlisted match evidence for an explicitly requested explanation, not raw
profile text. Never put this key in frontend configuration.

## Hybrid matching and evaluation

The production hybrid score uses the following factor weights:

| Factor | Weight |
|---|---:|
| Sector | 25 |
| Funding stage | 20 |
| Financial compatibility | 20 |
| Geography | 10 |
| Semantic similarity | 25 |

Known factor scores are normalized to `[0, 1]`. Compatibility is the
weight-normalized sum of known factors; evidence coverage is the share of total
weight with known evidence; the ranking score is compatibility multiplied by
evidence coverage. Unknown or unverified inputs are not treated as a mismatch.
When semantic inference is unavailable, the response identifies structured-only
mode rather than pretending the semantic factor was scored. The
[architecture overview](docs/architecture/OVERVIEW.md#hybrid-matching)
documents eligibility, tie-break ordering, and factor behavior.

Version 2 is the corrected synthetic evaluation: 10 distinct requesters, 100
distinct candidate profiles, and 10 scenarios. Results below are macro-averaged
across scenarios:

| Method | P@1 | P@3 | P@5 | Recall@3 | Recall@5 | NDCG@3 | NDCG@5 | MRR |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Structured-only | 1.000 | 1.000 | 0.700 | 0.600 | 0.700 | 0.976 | 0.882 | 1.000 |
| Semantic-only | 0.500 | 0.567 | 0.520 | 0.340 | 0.520 | 0.381 | 0.419 | 0.675 |
| Hybrid-v1 | 1.000 | 0.900 | 0.760 | 0.540 | 0.760 | 0.725 | 0.801 | 1.000 |

These authored synthetic results are useful for reproducible ranking
diagnostics only. They do **not** establish real-world recommendation accuracy,
investment outcomes, statistical significance, or universal hybrid superiority.
Version-1 dataset/results remain preserved as historical artifacts. See the
[evaluation methodology and complete results](docs/evaluation/METHODOLOGY_AND_RESULTS.md).

To reproduce version 2 from `backend/` after installing dependencies and
downloading the model once:

```powershell
$env:HF_HUB_OFFLINE = "1"
python scripts\evaluate_matching.py
```

```bash
HF_HUB_OFFLINE=1 python scripts/evaluate_matching.py
```

The runner writes evaluation artifacts in the repository's evaluation folder;
review those changes before keeping or staging them.

## Automated verification

Run backend checks from `backend/`. These environment overrides keep the test
process away from the configured PostgreSQL database and disable the default
local Chroma path; persistence tests use temporary directories.

**Windows PowerShell:**

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
$env:DATABASE_URL = "sqlite://"
$env:CHROMA_ENABLED = "false"
python -m unittest discover -s tests -v
python -m compileall -q app tests scripts
python -m pip check
Remove-Item Env:DATABASE_URL
Remove-Item Env:CHROMA_ENABLED
```

**Linux/macOS:**

```bash
cd backend
source .venv/bin/activate
DATABASE_URL=sqlite:// CHROMA_ENABLED=false python -m unittest discover -s tests -v
python -m compileall -q app tests scripts
python -m pip check
```

Run frontend checks from `frontend/`:

```bash
npm test
npm run build
```

The tests use isolated SQLite fixtures and temporary Chroma directories. They
do not replace a separately managed PostgreSQL migration/integration test or a
real external-provider test.

## Troubleshooting

- **Backend reports `DATABASE_URL must be set`:** confirm `backend/.env` exists
  and that commands are run from `backend/`.
- **Database connection refused or authentication fails:** confirm the
  PostgreSQL service is running, the database/role were created, the configured
  URL is correct, and special password characters are URL-encoded.
- **Missing table or column errors:** on a new database, run
  `python create_tables.py`, then apply all three SQL migrations in the order
  above; the API does not run the full migration sequence automatically.
- **JWT secret validation fails:** generate a fresh random value of at least
  32 characters and set it in `backend/.env`.
- **PowerShell cannot activate `.venv`:** use
  `.\.venv\Scripts\python.exe` directly for Python/pip commands, or follow the
  local execution policy instead of changing it globally.
- **First semantic match is slow or fails to load the model:** allow the model
  download to complete, check network access and free disk space, or use
  structured-only mode until the model is available.
- **Chroma diagnostics report unavailable:** check `CHROMA_ENABLED`, the
  backend working directory, and write permissions for the configured local
  persistence directory. Chroma is not required for PostgreSQL candidate
  eligibility.
- **Frontend cannot reach the API:** check that Uvicorn is running at port
  8000 and `frontend/.env` points to `http://localhost:8000`; restart Vite
  after editing frontend environment variables.
- **Frontend request fails CORS checks:** local development is configured for
  Vite at `localhost:5173` and `127.0.0.1:5173`; other origins need an
  intentional backend CORS configuration change.
- **`npm ci` reports a lockfile mismatch:** use the project Node/npm versions
  above and ensure `package.json` and `package-lock.json` are both present and
  unchanged.

## Technical documentation

- [Architecture and implemented behavior](docs/architecture/OVERVIEW.md)
- [API endpoints, schema, and migration notes](docs/architecture/API_AND_DATA.md)
- [12 editable architecture and UML diagrams](docs/diagrams/README.md)
- [Requirements traceability](docs/testing/REQUIREMENTS_TRACEABILITY.md)
- [System testing report](docs/testing/SYSTEM_TEST_REPORT.md)
- [Version 1 and version 2 evaluation methodology/results](docs/evaluation/METHODOLOGY_AND_RESULTS.md)
- [Deployment readiness and production limitations](docs/deployment/DEPLOYMENT_READINESS.md)
- [Cleanup inventory](docs/deployment/CLEANUP_INVENTORY.md)
- [Demonstration instructions](docs/demonstration/DEMONSTRATION_SCRIPT.md)
- [Original project specification](PROJECT_SPEC.md)
- [Development task record](TASKS.md)

## Known limitations

- No frontend registration form; startup/investor registration is performed
  through the Swagger API. Admin creation is a separate interactive script.
- PostgreSQL enumerates candidates; ChromaDB does not provide nearest-neighbor
  candidate retrieval.
- Evaluation is based on synthetic, authored profiles and is not evidence of
  real-world recommendation accuracy.
- SQL migrations are manual and have no migration ledger. The connection-role
  triggers are installed only by the explicit trigger migration.
- The vector store is local and process coordination is not designed for
  multiple backend replicas.
- Production CORS configuration, hosting, TLS, rate limits, operational
  monitoring, and deployment secrets management are not configured here.
- Accessibility verification and high-volume performance testing are
  incomplete.

## Future enhancements

- Add a public Startup/Investor registration interface with appropriate abuse
  controls.
- Evaluate vector-based candidate retrieval while retaining PostgreSQL
  eligibility enforcement and explainable scoring.
- Validate recommendation quality using consented, privacy-reviewed,
  independently assessed real-world data.
- Introduce versioned migration tooling and CI checks for clean database
  initialization.
- Add deployment-specific CORS, operational monitoring, scaling, and
  accessibility improvements.

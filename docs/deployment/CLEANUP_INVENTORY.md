# Non-destructive cleanup inventory

Inventory only; nothing was deleted. The workspace is under OneDrive and
contains live local state and historical evidence, so cleanup requires care.

| Candidate | Finding | Safe action / disposition |
|---|---|---|
| `backend/__pycache__/` and other `__pycache__` folders | Generated Python bytecode cache | Re-creatable; may be removed when no Python process is using it. Not removed. |
| `frontend/dist/` | Re-creatable production build output; useful for local preview | Rebuild with `npm run build`; keep if needed for a demonstration. Not removed. |
| `frontend/node_modules/` | Installed dependency tree, not source | Re-creatable with `npm ci`; retain for current local work. Not removed. |
| `backend/.venv/` | Local Python virtual environment, not source or database | Re-creatable from `requirements.txt`; retain for current verification/demo. Not removed. |
| `stage6_desktop_startup.png` (about 119 KB) | Historical browser screenshot | Keep as verification evidence unless the owner confirms it is redundant. |
| `stage6_mobile_connections.png` (about 22 KB) | Historical browser screenshot | Keep as verification evidence unless the owner confirms it is redundant. |
| `sql dump` (zero bytes) | Empty, extensionless file; purpose unknown | Do not remove until the owner confirms it is not intended evidence or an incomplete backup artifact. |
| `database_backups/` | Contains database backup data | Protected; do not delete, move, or sync elsewhere without authorization and verified recovery copy. |
| `backend/chroma/` | Live persistent vector store | Protected; do not delete collections or data as cleanup. |
| Local `.env` files (not `.env.example`) | Local configuration may contain secrets | Protected; not inspected or modified. The backend example was recreated with placeholders only. Keep real files out of source control and review OneDrive scope. |
| `docs/evaluation/*` v1 and v2 artifacts | Original historical results and corrected reproducible evaluation | Preserve both versions; they are required evidence. |
| `backend/migrations/*` | Schema evolution scripts, including role constraints | Preserve; not disposable artifacts. |
| `frontend/src/pages/WorkspacePage.jsx` | Stage 1 foundation/placeholder fallback. Current explicit role routes map to implemented pages, so no current navigation item uses this component. | Candidate for a later route cleanup after confirming all route behavior; not deleted. |
| `frontend/src/pages/auth/LoginPage.jsx` registration note | Historical finding: the sign-in page once said registration would be available later despite the backend API. | Resolved by the public Startup/Investor `/register` page and sign-up link. This entry is retained as historical cleanup evidence; see the registration release addendum in `docs/testing/SYSTEM_TEST_REPORT.md`. |
| `backend/reset_*password*.py`, `backend/seed_demo_data.py` | Account-reset/seed utilities can change local account state; their contents were not inspected for this cleanup inventory. | Retain and do not run during routine testing or demonstration; review separately before any authorized use. |

No separate temporary test scripts or log files were identified in the project
source inventory. Test code and evaluation scripts are intentional and should
not be removed as temporary artifacts. The existing README, system report, and
traceability matrix serve distinct purposes and are not redundant.

Before any cleanup that could affect demonstration data, screenshots, backups,
credentials, ChromaDB, or historical evaluation artifacts, obtain explicit
owner approval and verify the exact target and recovery state.

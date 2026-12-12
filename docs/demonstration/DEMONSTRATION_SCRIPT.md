# SmartFund local demonstration script

## Before the session

1. Use a local, non-production PostgreSQL database and the already configured
   persistent Chroma directory. Confirm both targets before starting services.
2. Start the backend from `backend/` and the frontend from `frontend/` using
   the [README instructions](../../README.md#local-setup).
3. Confirm `http://localhost:8000/health`, `http://localhost:8000/db-check`,
   and the frontend load successfully.
4. Use designated existing demo accounts and synthetic profile data. Do not
   include credentials in slides, screenshots, or notes. Do not run reset/seed
   scripts just to prepare the demonstration.
5. Use existing demo profiles read-only unless the owner explicitly approves
   changes. Connection creation, feedback, and admin account actions persist
   state; use only designated synthetic accounts for those steps.
6. If Gemini is enabled, explain that an explicit AI Match Insights request
   sends reduced factor evidence to an external provider and show the UI
   disclosure first. If it is disabled or fails, identify the deterministic
   fallback accurately. Do not trigger a real provider request unless the
   demo owner has approved it.
7. For a public sign-up walkthrough, use a disposable local database or
   specifically designated synthetic accounts. Do not add test accounts to a
   shared demonstration dataset.

## Walkthrough

### 0. Public account registration

1. Open <http://localhost:5173/register> (or choose **Sign up** from the
   sign-in page).
2. Create a synthetic Startup or Investor account with a valid email and a
   password of at least eight characters. Public registration does not offer
   Admin.
3. Confirm the success message and return to `/login`; sign in with the
   account created for this isolated walkthrough.
4. The user opens the selected role's workspace. Follow its missing-profile
   prompt to create a profile separately; registration does not create one.
5. Remove test accounts only by disposing of the isolated database through its
   approved local setup/cleanup procedure. Do not run destructive cleanup
   against the shared demonstration database.

### 1. Startup workspace

1. Sign in with the designated startup account; confirm the authenticated
   workspace opens and the header says **Startup**.
2. Show the overview and profile page. Explain discoverability and the fields
   used as matching evidence.
3. Open Investor Discovery and show profiles that are currently active and
   discoverable. Avoid exposing unrelated real personal information.
4. Open Matches. Review the score, evidence coverage, factor explanations, and
   pagination. Explain that scores are compatibility indicators, not success
   predictions.
5. Open a match detail dialog. Show **AI Match Insights**, distinguish
   provider-generated (`gemini`) and deterministic explanations by the visible
   source label, and point out the external-processing disclosure.

### 2. Investor workspace

1. Sign in with a designated investor account; confirm the header says
   **Investor**.
2. Show investor profile preferences, Startup Discovery, and ranked Matches.
3. Compare one fit and one limitation in the factor breakdown. Explain that
   missing/unverified evidence is treated as unknown rather than silently
   assumed compatible.
4. If approved, request an explanation and show its source label/fallback
   behavior.

### 3. Connection and feedback lifecycle

1. From a designated synthetic startup or investor account, submit a
   connection request to a designated counterpart. This creates a persistent
   relationship and notification record.
2. Sign in as the counterpart and accept or decline the request from the
   Connections page. Show the updated relationship state.
3. Return to the sender and show the corresponding outgoing/accepted state.
   The notification backend exists, but the shared header intentionally has no
   notification control.
4. Submit one recommendation feedback value/reason using a synthetic pair.
   Explain that current feedback is stored and auditable by scoring version;
   it does not retrain or change the matching weights.

### 4. Admin workspace

1. Sign in with a designated admin account; confirm the header says **Admin**.
2. Show dashboard counts, user list, and startup/investor profile review.
3. Show the account activation/deactivation controls without changing the
   state of real or demo users. If a state transition is needed for the demo,
   use a separately designated synthetic account and owner approval.
4. If useful, show vector diagnostics read-only. Do not run reconciliation
   during a demonstration unless the owner has confirmed the database/vector
   target and authorized cleanup.

## Closing points

- Startup and investor candidate visibility is determined by PostgreSQL
  active/discoverable status.
- ChromaDB persists/reuses local candidate embeddings; it is not currently a
  nearest-neighbor candidate retrieval engine.
- Gemini is optional and used only for requested explanations, not candidate
  ranking. Deterministic explanations are a distinct fallback.
- Evaluation results are synthetic and do not establish real-world prediction
  accuracy.
- Do not reset the database, modify passwords, reseed accounts, or remove
  persistent data as part of the walkthrough.

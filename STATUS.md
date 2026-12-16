# Implementation progress

## Completed phases

- **Phase 0 — Baseline:** Workspace and baseline checks were recorded in `docs/baseline-report.md`.
- **Phase 1 — Frontend:** UI fixes and tests were completed; the reported final result was 40 frontend tests passing, build and secret scan passing, and zero audit vulnerabilities.
- **Phase 2 — Backend tests/types:** Deno type-check and 66 backend tests passed under Deno and Node.
- **Phase 3 — Local Supabase:** Migrations 001–005 at the time (006–007 were added in Phase 4), RLS/security checks and local smoke tests passed (27/27 smoke, 56/56 security). No production Supabase changes were made. Vector remains an unchanged local observability issue.

## Phase 4 — Hardening (in progress; live-test blocker)

### Completed

- Added claim approval compensation guarded by a row lock, same-claim item-status idempotency, and regression coverage for concurrent approval.
- Item deletion requests Claims to reject pending claims and audit each automatic rejection; failure is logged and does not undo item deletion.
- Added webhook delivery deduplication and migration `006_webhook_idempotency.sql`.
- Enforced JSON size limits using UTF-8 byte length; tightened internal status body validation and webhook failure-result handling.
- Added distinct `dry_run` email outcomes and migration `007_webhook_dry_run_status.sql` locally; the status is not recorded as `sent`.
- Updated frontend email/claim notification presentation for `sent`, `skipped`, `dry_run`, `failed`, and unknown outcomes.
- Documented per-instance write limits, audit privacy, CORS assumptions, role re-login behavior, and the known Vector issue.
- Applied migration 006 to the local database only. Counts remained unchanged: profiles 3, items 4, claims 0, webhook deliveries 6.
- Prepared local smoke/security scripts with a strict loopback-only target guard, verified cleanup for generated records/photos, preference restoration in `finally`, and explicit residual audit/webhook evidence.
- The scripts load test configuration only from the process environment or `.env.test.local`; `ALLOW_REMOTE=1` cannot bypass the local-only guard.

### Verification

- `npm run test:functions:node`: **79 passed, 0 failed** (exit 0).
- `deno check --node-modules-dir=auto supabase/functions/*/index.ts supabase/functions/_tests/*.test.ts`: **passed** (exit 0).
- `deno test --node-modules-dir=auto supabase/functions/_tests`: **79 passed, 0 failed** (exit 0).
- `npm run scan:secrets`: **passed** after excluding the git-ignored `supabase/.env.local` private runtime config from source scanning.
- `npx supabase migration up --local`: migration 006 applied successfully to `127.0.0.1:54322`; migration 007 was subsequently applied locally. Migrations 001–007 are recorded locally.
- Docker engine: 29.10.1. Local database and Supabase containers remain running; Vector remains `Restarting`.
- Previous verification for the dry-run/frontend changes: Node function tests 86/86, frontend tests (count to be re-confirmed on a clean clone), and `npm run build` passed; production-function Deno type-check passed.
- Current safety-preparation verification: `node --test scripts/lib.test.mjs` **5 passed, 0 failed** (exit 0); syntax checks for the modified `.mjs` files passed (exit 0). These checks made no Supabase or external requests.

### Blocker and remaining acceptance checks

- Live smoke and security suites remain **not run**. The previous readiness inspection found `.env.test.local` and required local test credentials absent; it also recorded that the project `.env` targeted hosted Supabase. This operation did not read or modify `.env`, add credentials, or run the live suites.
- Both scripts now share the strict loopback-only guard and never follow redirects; a hosted target is refused even when `ALLOW_REMOTE=1` is set.
- The last Edge Runtime inspection found `EMAIL_DRY_RUN` unset and `RESEND_API_KEY` empty/absent. `supabase/.env.local` alone does not configure an already-running runtime. The safe local serving method is `npx supabase functions serve --env-file supabase/.env.local`; this operation inspected CLI help only and did not start or restart the runtime.
- Provide the local stack URL/key and the six credentials for existing local test accounts in the process environment or `.env.test.local`, then start local function serving with dry-run enabled before any authorized live tests.
- **Phase 4 is not accepted. Do not begin Phase 5 until this blocker is resolved and live checks pass.**

No hosted migration, Edge Function, application deployment, container reset, database reset, or database rebuild was performed.

## Finalization pass (code and documentation complete; live gates remain)

Done:
- README deploy steps now cover migrations 001–007, a names-only environment variable table, a server-side password-length step, and the new checks.
- `npm run scan:history` (every commit, every branch) and `npm run check:boundaries` (a service may read only its own schema) added, both run in CI. The boundary check was verified to fail on an injected violation.
- `docs/api-contract.md` has a sample request and response for every endpoint; `docs/architecture.md` lists the security measures, failure handling and the accepted tradeoff.
- `docs/submission-checklist.md` holds the pre-demo checklist; the sign-up form now requires 8+ characters.

Still required before the demo (these need the real repo, Docker or the hosted project, so they are not claimed as passed):
1. `npm run scan:history` on the real clone; rotate any key it reports.
2. Local live suites: `npm run smoke` and `npm run security` against the local stack. Phase 4 stays "not accepted" until both pass; record the pass counts here.
3. Hosted project: apply migrations 006–007, redeploy all functions, set a real `RESEND_API_KEY`, leave `EMAIL_DRY_RUN` unset, set the minimum password length to 8, confirm `/health` is OK.
4. Send one real test email from `/integrations` and confirm it arrives.
5. Fill in member names in `docs/presentation-guide.md`; confirm every member has commits and reviewed PRs.
6. Work only on `emfv1-pmssystems` and feature branches. Never push to `main`.

## Phase 5: Finalization against the IT 109 rubric (in progress)

Done in code and docs (no application logic changed):

- `npm run scan:history` scans every commit on every branch for secrets; CI runs it with full history.
- `npm run check:boundaries` fails if a service reads another service's schema; CI runs it. Verified to catch a deliberate violation.
- `npm run hooks:install` blocks pushes to `main` on a teammate's machine (instructor rule). Team workflow is in the README.
- README: migrations 001 to 007, names-only environment variable table, team workflow.
- `docs/api-contract.md`: sample request and response for every endpoint.
- `docs/architecture.md`: security measures mapped to the rubric, failure handling, accepted tradeoff, Mermaid diagram. PNG diagram retitled to final.
- `docs/submission-checklist.md`: day-before and demo checklist.

Verified in the authoring environment: secret scan, boundary check, script tests (5/5) and backend tests (86/86 under Node).

**Still to do (cannot be done from the authoring environment):**

- [ ] Fresh clone from the real repo: `npm ci`, `npm test`, `npm run build`, `npm run dev`.
- [ ] `npm run scan:history` on the real repo history (rotate any key it reports).
- [ ] Phase 4 live suites: `npm run smoke` and `npm run security` against the local stack.
- [ ] Hosted project: apply migrations 006 and 007, redeploy functions, real `RESEND_API_KEY`, no `EMAIL_DRY_RUN`; confirm a real email arrives.
- [ ] Fill the member names in `docs/presentation-guide.md`.
- [ ] GitHub: feature branches, reviewed PRs into `emfv1-pmssystems`, commits from every member; instructor added as collaborator.

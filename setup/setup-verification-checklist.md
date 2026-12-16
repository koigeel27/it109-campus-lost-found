# IT-109 Setup Verification Checklist

Use this checklist on a newly configured Windows computer. Record
whether each check was verified locally, against hosted Supabase, or
still needs manual confirmation.

## A. Computer prerequisites

-   [ ] Windows 10/11 and PowerShell available.
-   [ ] Git installed: `git --version`.
-   [ ] Node/npm installed; Node version matches the repository
    requirement.
-   [ ] Docker Desktop installed and running: `docker info`.
-   [ ] Deno installed if using native Deno backend tests:
    `deno --version`.

## B. Repository

-   [ ] Correct repository cloned.
-   [ ] Correct handoff branch confirmed with project owner.
-   [ ] `git rev-parse --show-toplevel` shows the intended project root.
-   [ ] `git branch --show-current` shows the intended branch.
-   [ ] `git status --short --branch` reviewed.
-   [ ] `npm ci` completed successfully.

## C. Environment and secrets

-   [ ] `.env` created from `.env.example` if needed.
-   [ ] `.env` is ignored by Git: `git check-ignore .env`.
-   [ ] `VITE_SUPABASE_URL` points to the intended local or hosted
    project.
-   [ ] `VITE_SUPABASE_ANON_KEY` is the matching public/publishable key.
-   [ ] No service-role key or server secret is present in the frontend
    environment.
-   [ ] Local Edge Function environment file configured from inspected
    requirements.
-   [ ] No secret values printed in terminal captures or shared.

## D. Local Supabase (Path A only)

-   [ ] Docker engine is healthy.
-   [ ] `npx --yes supabase@latest start` completed.
-   [ ] `npx --yes supabase@latest status` shows expected local
    services.
-   [ ] Actual API URL, Studio URL and keys recorded privately.
-   [ ] Local database migrations applied using the approved local
    procedure.
-   [ ] Any seed/demo SQL inspected before execution.
-   [ ] `item-photos` bucket and policies match current
    migrations/configuration.
-   [ ] Edge Functions are serving locally.
-   [ ] `systems-health` gateway JWT behavior matches
    `supabase/config.toml`.

## E. Frontend and application

-   [ ] `npm run dev` starts Vite.
-   [ ] Browser opens the URL printed by Vite.
-   [ ] Sign-up works with a test account.
-   [ ] Login and logout work.
-   [ ] Item report submission works.
-   [ ] Item browse/detail works.
-   [ ] Admin verification works with an authorized admin account.
-   [ ] Claim submission works.
-   [ ] Claim review/decision works.
-   [ ] Return workflow works.
-   [ ] Profile/account features work.

## F. Integrations

-   [ ] REST integration checked against intended backend.
-   [ ] RPC integration checked against intended database state.
-   [ ] Webhook signature and receiver behavior checked safely.
-   [ ] Email integration configuration inspected.
-   [ ] Effective local `EMAIL_DRY_RUN=true` confirmed before
    notification tests.
-   [ ] No real email was sent unintentionally.
-   [ ] Mocked tests are not being represented as proof of live provider
    delivery.

## G. Automated checks

-   [ ] `npm test` passes.
-   [ ] `npm run build` passes.
-   [ ] `npm run test:functions:node` passes.
-   [ ] `npm run test:functions` passes if Deno is installed and script
    is supported.
-   [ ] `npm run scan:secrets` passes.
-   [ ] `npm run scan:history` passes.
-   [ ] `npm run check:boundaries` passes.
-   [ ] `npm audit --audit-level=high` completes; registry/network
    errors are recorded as inconclusive, not as a clean audit.

## H. Live smoke/security checks

Only run these against a local loopback backend with dedicated local
test accounts, after inspecting the scripts and confirming email dry-run
behavior.

-   [ ] Local target verified as loopback.
-   [ ] Test accounts are dedicated local accounts.
-   [ ] Side effects and cleanup behavior reviewed.
-   [ ] `npm run smoke` completed and output saved.
-   [ ] `npm run security` completed and output saved.
-   [ ] Cleanup failures investigated.
-   [ ] Persistent audit/webhook history left by the tests understood.

## I. Hosted project (Path B only)

-   [ ] Correct hosted project confirmed with owner.
-   [ ] Hosted URL and public key match that project.
-   [ ] No hosted migration applied without approval.
-   [ ] No function deployed without approval.
-   [ ] No secrets or dashboard settings changed without approval.
-   [ ] Hosted health and live integrations independently verified.

## J. Shutdown and handoff

-   [ ] Vite server stopped with `Ctrl+C`.
-   [ ] Local Functions serve process stopped with `Ctrl+C`.
-   [ ] Local Supabase stack stopped if no longer needed:
    `npx --yes supabase@latest stop`.
-   [ ] No secrets included in screenshots or handoff notes.
-   [ ] Verification results clearly distinguish local, hosted, mocked,
    and unverified evidence.

## Status labels

Use these labels in a handoff report:

-   **VERIFIED LOCALLY** --- reproduced on the local Docker/Supabase
    stack.
-   **VERIFIED HOSTED** --- confirmed against the named hosted Supabase
    project.
-   **VERIFIED BY TEST** --- automated test passed; state whether mocks
    or live services were used.
-   **NEEDS MANUAL CONFIRMATION** --- repository or account detail not
    yet checked.
-   **NOT VERIFIED** --- no reliable evidence yet.

A successful local setup does not establish that hosted deployment is
healthy.

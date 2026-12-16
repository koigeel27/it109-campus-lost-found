# Campus Lost & Found

**Group:** PMS Systems | **Branch:** `emfv1-pmssystems` | **Architecture:** Microservices on Supabase | **Track:** Web (React + Vite)

Students and staff report lost and found items, search them, and file claims. Admins verify reports, decide claims and record returns.

## Run it from a fresh clone

You need Node.js 22 (LTS) and Git.

```bash
git clone https://github.com/Caeilanlightwood77/it109_emfv1.git
cd it109_emfv1
git switch emfv1-pmssystems
npm ci
cp .env.example .env        # Windows Command Prompt: copy .env.example .env
```

Open `.env` and paste the group's project URL and **publishable** key (ask the Part B owner privately). Then:

```bash
npm run dev                 # http://localhost:5173
```

Sign up, log in, report an item. The backend must be deployed first (see "Deploy the backend").

`.env` is never committed. Only `.env.example` is. The browser only ever gets two public values: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable key).

## Team workflow (read before you push)

**Never push to `main`.** A commit on `main` stays in the history forever, and the instructor has said it will have consequences. Our shared branch is `emfv1-pmssystems`.

1. Run `npm run hooks:install` once in your clone. It blocks any push to `main` on your machine.
2. `git switch emfv1-pmssystems && git pull`, then `git switch -c feature/<your-part>`.
3. Commit small and often, then `git push origin feature/<your-part>` (always name the branch).
4. Open a pull request with **base = `emfv1-pmssystems`** (GitHub defaults to `main`; change it). Another member reviews and merges it.
5. Never commit `.env`, `supabase/.env.local` or `supabase/.temp/`. Run `npm run scan:secrets` and `npm run scan:history` before every PR.

## Environment variables (names only)

| Where | Variable | Purpose |
|---|---|---|
| Browser (`.env`) | `VITE_SUPABASE_URL` | Project URL (public) |
| Browser (`.env`) | `VITE_SUPABASE_ANON_KEY` | Publishable key (public) |
| Edge Function secrets | `SERVICE_TOKEN` | Service-to-service calls |
| Edge Function secrets | `WEBHOOK_SECRET` | Signs and verifies the claim webhook |
| Edge Function secrets | `RESEND_API_KEY` | Third-party email API |
| Edge Function secrets | `EMAIL_FROM` | Sender address (optional) |
| Edge Function secrets | `EMAIL_DRY_RUN` | Local testing only; never set when hosted |
| Supplied by Supabase | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL` | Never copied into the browser or Git |
| Local test scripts (`.env.test.local`) | `TEST_ADMIN_*`, `TEST_USER_A_*`, `TEST_USER_B_*` (email, password) | Live smoke and security suites |

## Checks

```bash
npm run scan:secrets            # no private keys in files, .env ignored, bundle clean
npm run scan:history            # no keys in any commit of the Git history (run before submitting)
npm run check:boundaries        # no service reads another service's schema
npm run hooks:install           # blocks pushes to main on this machine (run once)
npm test                        # frontend tests (Vitest)
npm run build                   # production build
npm audit --audit-level=high    # must show no high or critical issue
npm run test:functions          # backend tests (needs Deno: https://deno.com)
npm run test:functions:node     # same backend tests with Node 22, if Deno is not installed
```

Live test scripts read configuration from the process environment or the git-ignored `.env.test.local`. They never load `.env` and always refuse non-local targets; use the local Supabase stack and local-only credentials:

```bash
npm run smoke                   # local happy path: report → verify → claim → approve → return
npm run security                # local 401/403/404/422/413 checks, injection, uploads, webhook
```

Set `VITE_SUPABASE_URL=http://127.0.0.1:54321`, `VITE_SUPABASE_ANON_KEY`, and the six test-account variables below in your shell or the git-ignored `.env.test.local`; never put test credentials in `.env`. The scripts accept only loopback hosts (`localhost`, `127.0.0.1`, or `::1`). `ALLOW_REMOTE` cannot bypass this guard.

Claim notifications can call Resend unless the local Edge Runtime has `EMAIL_DRY_RUN=true`. Setting this in `supabase/.env.local` alone does not affect an already-running runtime. The Supabase CLI help confirms that `npx supabase functions serve --env-file supabase/.env.local` serves functions locally and loads that file (overriding function env files). Start that local serving process only when ready to test, keep it running for the test session, and do not use `--no-verify-jwt`; the local configuration keeps gateway verification enabled for `systems-health`.

The suites create test items, claims, photos, and audit/webhook records. Cleanup deletes and verifies only records created by the run, restores the original notification preference, and removes/verifies uploaded photos. Audit logs and webhook-delivery history intentionally remain as test evidence. Every cleanup failure is reported and fails the run; use dedicated local test accounts.

## Folder structure

```
src/
├── app/            App shell, routes, providers, global styles, main.jsx
├── features/       One folder per domain: auth, items, claims, accounts, admin, integrations, status
│   └── items/      api/ (ItemsApi class) · components/ · hooks/ · pages/ · types.js (Item model) · index.js (public exports)
├── shared/         ApiClient, UI (Modal, Toast, ...), utils, BaseModel, hooks
└── lib/            Configured third-party clients: supabase.js (Auth only), env.js
supabase/
├── migrations/     SQL, applied in number order
├── functions/
│   ├── _shared/    Backend kit: Router, Validator, AuthService, RateLimiter, signing, Database, Audit, Storage, Email
│   ├── accounts-service/  items-service/  claims-service/    One folder per service: repository · service · routes
│   ├── webhook-claim-created/  rpc-daily-summary/  systems-health/
│   └── _tests/     Backend tests
├── manual/         SQL you run by hand: first-admin.sql, demo-rows.sql
└── config.toml     Per-function verify_jwt settings
scripts/            scan-secrets, api-smoke, security-check
docs/               architecture, api-contract, security-test-plan, accessibility-checklist, presentation-guide, demo-guide
```

Features talk to each other only through their `index.js`. Each feature uses its own API class; no page calls the database directly.

## Deploy the backend (one person does this, tell the group first)

This is a shared project. Do these in order.

1. **Migrations.** Supabase dashboard → SQL Editor. Run `001` to `007` in `supabase/migrations/`, in order. (If 001 and 002 already ran, start at 003; if 001–005 already ran, run only `006` and `007`. All files are safe to re-run.) `008_hosted_consistency_repair.sql` is an additive, no-row-delete repair migration for deployments that may have missed earlier private-schema migrations; it should be reviewed and applied only if hosted migration/schema verification shows gaps. Then check that every row shows `true`:
   ```sql
   select schemaname, tablename, rowsecurity from pg_tables where schemaname in ('accounts','items','claims');
   ```
2. **Storage.** Storage → New bucket → name `item-photos`, **private** (public off). Add no policies.
3. **Secrets.** Edge Functions → Secrets. Add: `SERVICE_TOKEN` and `WEBHOOK_SECRET` (any long random strings, for example 40 characters each, **different from any local values**), `RESEND_API_KEY`, and `EMAIL_FROM`. Do **not** set `EMAIL_DRY_RUN` on the hosted project; it is for local testing only and sends no real email (optional; the default sender is `onboarding@resend.dev`, which can only email your own Resend account address). Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_DB_URL` itself.
4. **Deploy the functions.**
   ```bash
   npx supabase@latest login
   npx supabase@latest functions deploy --project-ref YOUR_PROJECT_REF
   ```
   `supabase/config.toml` turns the gateway JWT check off for the services (they verify the token themselves) and on for `systems-health`. If the CLI fails on your network, try a phone hotspot, or use the **Deploy Edge Functions** GitHub Action (needs repository secrets `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF`). Multi-file functions cannot be pasted into the dashboard editor.
5. **Password rule.** Set the Supabase Dashboard minimum password length to 12. The local `supabase/config.toml` also declares `minimum_password_length = 12`. Registration and password-change screens enforce uppercase, lowercase, number, symbol and 12-character requirements, but the Dashboard is the hosted enforcement source. Optionally verify leaked-password protection and rate limits in the Dashboard.
6. **Recovery redirect.** In Supabase Auth URL configuration, allow `http://localhost:5173/reset-password` and the hosted application's `/reset-password` URL. The app requests recovery through `resetPasswordForEmail()` and updates it through `updateUser({ password })`.
6. **First admin.** Sign up in the app, then run `supabase/manual/first-admin.sql` (change the email), then log out and back in.
7. **Verify.** Open `https://YOUR_PROJECT_REF.supabase.co/functions/v1/items-service/health` in a browser. You want `"status":"OK","database":"OK"`.

### Test accounts for the live scripts

Use three existing local users (one must be an admin) and put these in your shell or `.env.test.local` (never put credentials in `.env` or commit them):
`TEST_ADMIN_EMAIL`, `TEST_ADMIN_PASSWORD`, `TEST_USER_A_EMAIL`, `TEST_USER_A_PASSWORD`, `TEST_USER_B_EMAIL`, `TEST_USER_B_PASSWORD`.

## Old functions

The skeleton functions `accounts-health`, `items-health` and `claims-health` are replaced by `GET /health` on each service. If they are still deployed, delete them from the dashboard once you no longer need them. The old table `public.items` is closed by migration 005.

## Documentation

`docs/architecture.md` · `docs/api-contract.md` · `docs/security-test-plan.md` · `docs/accessibility-checklist.md` · `docs/presentation-guide.md` · `docs/demo-guide.md` · `docs/submission-checklist.md`

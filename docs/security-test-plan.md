# Security test plan

Run live checks only against the local Supabase stack. The scripts read process settings or the git-ignored `.env.test.local`, never `.env`, print the target URL, and refuse every non-loopback host. `ALLOW_REMOTE=1` cannot bypass the guard. Set `VITE_SUPABASE_URL=http://127.0.0.1:54321`, `VITE_SUPABASE_ANON_KEY`, and the six `TEST_ADMIN_*`, `TEST_USER_A_*`, and `TEST_USER_B_*` credentials for existing local accounts.

`supabase/.env.local` is not automatically loaded by an already-running Edge Runtime. To serve local functions with `EMAIL_DRY_RUN=true`, use `npx supabase functions serve --env-file supabase/.env.local` while the local stack is running. CLI help identifies `functions serve` as local-only and documents that the env file overrides function env files. Do not start or restart the runtime without the required authorization; do not use `--no-verify-jwt`.

These live checks create test items, claims, photos and audit/webhook-delivery rows. Cleanup deletes and verifies only records created by the run, restores the original notification preference, and removes/verifies uploaded photos. Audit logs and webhook-delivery history intentionally remain as test evidence. Cleanup failures are reported and fail the run. Use dedicated local accounts and review these persistent effects before running. Run `npm run scan:secrets` and the local `npm run security` first; then do the manual checks.

| # | Test | Expected | How |
|---|---|---|---|
| 1 | No token, garbage token, expired token on every service | 401 | `npm run security` |
| 2 | Member calls admin routes (`/audit`, `/profiles`, decisions, `scope=all`) | 403 | `npm run security` |
| 3 | Member B opens, edits, deletes A's pending item | 404 | `npm run security` |
| 4 | Member B edits A's verified item, uploads to it | 403 | `npm run security` |
| 5 | Client sends `owner_id` of someone else | ignored; owner is the caller | `npm run security` |
| 6 | Internal routes with no token or a user token | 401 | `npm run security` |
| 7 | `' OR 1=1 --` as title and as search | stored literally; no extra rows | `npm run security` |
| 8 | `<script>alert(1)</script>` as title | stored as text; shown as text | `npm run security` + look at the dashboard |
| 9 | Empty, too long, bad type, control character, malformed JSON, array body, 70 KB body | 422 / 400 / 413 | `npm run security` |
| 10 | 3 MB image, `.exe` renamed `.png`, SVG | 422 each | `npm run security` |
| 11 | Valid PNG | 200 with a signed URL, no storage path | `npm run security` |
| 12 | Open the storage URL directly (private bucket) | error | `npm run security` |
| 13 | Webhook with no signature, wrong signature, old timestamp, GET | 401, 401, 401, 405 | `npm run security`; also the **Call without signature** button on /integrations |
| 14 | CORS preflight | 204 | `npm run security` |
| 15 | Unknown route | 404, no stack trace or SQL in the body | `npm run security` |
| 16 | Secrets in files, `.env` tracked, bundle clean | pass | `npm run scan:secrets` |
| 17 | Secrets in Git history | no hits | `npm run scan:history` (every commit, every branch; also runs in CI). Rotate any key that appears; deleting the file is not enough |
| 17b | Service boundaries | each service reads only its own schema | `npm run check:boundaries` (also runs in CI) |
| 18 | Dependencies | no high or critical | `npm audit --audit-level=high` |
| 19 | Rate limit | 429 with `Retry-After` | with `EMAIL_DRY_RUN=true`, press **Send test email to me** 4 times in a minute; no real email is sent |
| 20 | RLS on every table | `rowsecurity = true` | SQL in the README, step 1 |
| 21 | Browser cannot read the data tables | `permission denied` / schema not exposed | In the browser console on the app: `supabase.schema('items').from('items').select()` fails |
| 22 | Log in as a member, type `/admin` in the address bar | redirected to the dashboard | manual |
| 23 | Log out, then press Back | sent to /login; no data shown | manual |
| 24 | Weak registration or password-change password | rejected; Supabase Dashboard policy must also enforce 12 characters | frontend tests and Dashboard verification |
| 25 | Password confirmation mismatch | rejected | frontend tests |
| 26 | Member types `/integrations`, `/status`, or `/admin/*` | redirected to `/dashboard` | route guard tests and manual verification |
| 27 | Forgot-password link and recovery page | recovery request uses Supabase; expired links show a safe error | manual Supabase Auth test |
| 28 | Valid JPEG, PNG or WebP; truncated/corrupted image | decoded formats are re-encoded; corrupted formats return 422 | backend photo tests |
| 29 | Valid signature but undecodable image | 422 and no storage upload | backend photo tests |

## Instructor's likely live tests

Open user B's item as user A (404). Call an endpoint with no token (401) and with an old token (401). Type `' OR 1=1 --` into the search box and the report form. Type `<script>alert(1)</script>` into a title. Upload a renamed `.exe`. Call the webhook without its header (401). Each one is covered above.

## Phase 4 hardening inventory

- **Write throttles:** Accounts `/me` and profile role/delete writes (30/minute per user); test email (3/minute); Items writes (60/minute per user), internal status (60/minute per function key), photo uploads (10/minute); Claims creation (10/minute), other user writes (60/minute), webhook test (5/minute), and internal item closure (60/minute). These are in-memory, per-function-instance limits, not distributed quotas.
- **Body/path validation:** JSON bodies must be objects and at most 64 KiB measured in UTF-8 bytes. Account preferences and role changes are typed/allow-listed; item fields and status transitions are validated; claim IDs, messages, decisions, webhook event fields, and internal actor/claim IDs are validated; route UUIDs are checked before SQL. Photo uploads are size- and signature-checked.
- **Webhook:** HMAC is checked before JSON parsing; the body is size-limited; event and UUID/title fields are validated; delivery outcomes are deduplicated by claim/event over a five-minute window.
- **Audit privacy:** Admin actions and automatic claim rejections are audited in their data transaction. Sanitized audit metadata retains only scalar identifiers/statuses and excludes email, phone, message, token, and secret fields.
- **CORS:** `Access-Control-Allow-Origin: *` is compatible with the current bearer-token-only client, which does not use cookies. Reassess before introducing cookie authentication.
- **Local observability:** Vector remains in a restarting state due to its unavailable Docker host endpoint. It was not changed; record this as an observability limitation, not an application test pass/fail.
- **Local test guard:** The API smoke/security scripts accept only loopback Supabase hosts; `ALLOW_REMOTE=1` has no effect. Set URL/key and test-user credentials in the process environment or `.env.test.local`; never put test credentials in `.env`.

## What this does not prove

The rate limiter is per function instance. Services share one Postgres instance. Role changes apply after the next login. No penetration test has been done by a third party.

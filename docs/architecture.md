# Architecture

**Project:** Campus Lost & Found · **Group:** PMS Systems · **Style:** microservices on one shared Supabase project

![Architecture](architecture-diagram.png)

GitHub renders this version of the diagram directly (the PNG above is the same design):

```mermaid
flowchart TB
  Web["React + Vite website<br/>publishable key only"] -->|sign in| Auth["Supabase Auth<br/>JWT, role in app_metadata"]
  Web -->|HTTPS + user token| Acc["accounts-service"]
  Web -->|HTTPS + user token| Itm["items-service"]
  Web -->|HTTPS + user token| Clm["claims-service"]
  Web -->|HTTPS + user token| Rpc["rpc-daily-summary"]
  Web -->|HTTPS + user token| Hlt["systems-health"]
  Clm -->|service token: item check, approve| Itm
  Itm -->|service token: item closed| Clm
  Clm -->|signed event, HMAC + timestamp| Hook["webhook-claim-created"]
  Hook -->|service token: owner email| Acc
  Hook -->|API key on server| Resend["Resend (third-party email)"]
  Hlt -->|GET /health| Acc
  Hlt -->|GET /health| Itm
  Hlt -->|GET /health| Clm
  Acc --- SA[("schema accounts")]
  Itm --- SI[("schema items")]
  Itm --- St[("Storage: item-photos, private")]
  Clm --- SC[("schema claims")]
  Hook --- SC
  Rpc -->|calls| Fn["public.daily_summary()"]
```

## Why microservices fits

Three jobs with different owners and different rules: who you are (Accounts), what was lost or found (Items), and who asks for it back (Claims). Each is its own Edge Function with its own routes, its own database schema, and its own audit log. They talk over HTTP, so one can fail while the others keep working.

## Parts

| Part | Job | Owns |
|---|---|---|
| `accounts-service` | Profiles, roles, notification preference, account deletion, owner contact lookup | schema `accounts` |
| `items-service` | Item CRUD, status workflow, photos | schema `items`, bucket `item-photos` |
| `claims-service` | Claim CRUD, decisions, webhook trigger | schema `claims` |
| `webhook-claim-created` | Receives the signed event, checks the owner's preference, sends the email | `claims.webhook_deliveries` |
| `rpc-daily-summary` | Calls the Postgres function `public.daily_summary()` | none |
| `systems-health` | Calls every service's `/health` and combines the answers | none |
| React website | Screens only. Auth through Supabase Auth, data through the services | none |

## Rules the design follows

- **No browser access to data.** Tables live in private schemas with RLS on, no policies, and all privileges revoked from `anon` and `authenticated`. Only the Edge Functions connect, through `SUPABASE_DB_URL`.
- **Every request is checked in code.** `AuthService` asks Supabase Auth who owns the token (a missing, forged or expired token is a 401). Admin status comes from `app_metadata`, which users cannot edit.
- **Services never read each other's tables.** Claims asks Items about an item with `GET /internal/items/:id` and a service token. Approving a claim calls `PATCH /internal/items/:id/status`. The claim stores a snapshot of the item title and owner.
- **Changes and audit rows share a transaction,** so an admin change never exists without its log line. Audit meta keeps ids and statuses only.
- **Approval compensates a cross-service failure.** Claims first asks Items to mark the item claimed for that claim, then updates the claim and audit row transactionally. If that transaction fails, it locks the claim row and restores the item to verified only while the claim is still pending. Item status retries are idempotent for that claim. If compensation itself is unavailable, the item may remain claimed while the claim is pending; retry approval after service recovery.
- **Deleting an item closes pending claims.** Items notifies Claims after deletion; Claims rejects each pending claim and writes an automatic audit row. The call is best-effort because the services have separate databases; if Claims is unavailable, Items logs the failure and the pending claim can remain.
- **Webhook sends are deduplicated** by claim and event for five minutes. Sent, skipped, and failed outcomes are recorded locally; a prior result is returned for duplicate requests during that window.
- **Secrets stay on the server.** `RESEND_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SERVICE_TOKEN` and `WEBHOOK_SECRET` are read with `Deno.env` inside functions. The browser has the project URL and the publishable key.

## Security measures used

Mapped to the six security parts of the IT 109 rubric.

| Rubric part | What this project does | Where |
|---|---|---|
| 1. Authentication | Supabase Auth (trusted provider) handles sign-up, hashing and sessions. Tokens expire; logout ends the session; every route except `/health` returns 401 without a valid token; the website redirects to `/login`. | `AuthService`, `src/app/routes/guards.jsx` |
| 2. Authorization | Tables sit in private schemas with RLS on, no policies and all privileges revoked from `anon` and `authenticated`, so the browser cannot reach them. Every rule (owner, admin, pending visibility) is checked on the server in `service.ts`. Another member's record returns 404. Admin comes from `app_metadata`, which users cannot edit. | migrations `003`, `005`; `service.ts` files |
| 3. Secrets | `.env` and `supabase/.env.local` are gitignored; `.env.example` has no values. Service-role key, `SERVICE_TOKEN`, `WEBHOOK_SECRET` and `RESEND_API_KEY` exist only as Edge Function secrets. `npm run scan:secrets` and `npm run scan:history` check files, the built bundle and every commit. | `scripts/`, `.github/workflows/ci.yml` |
| 4. Input validation | Every body, query and path value goes through `Validator` (type, length, format, UUID, enum). All SQL is parameterised. React escapes output. Photos are checked by their first bytes and a 2 MB limit. JSON bodies over 64 KB get 413. | `_shared/validation.ts`, `items-service/photo.ts` |
| 5. Secure integration | HTTPS everywhere (Supabase). The webhook needs an HMAC-SHA-256 signature over timestamp and body, and rejects missing, wrong or older than 5 minutes with 401. Services check a service token in constant time. Outside calls have timeouts, and per-user rate limits cap writes, claims and test emails. | `_shared/signing.ts`, `serviceClient.ts`, `rateLimit.ts` |
| 6. Errors and dependencies | Users get a short friendly message and a `request_id`; stack traces and SQL errors are logged on the server only. `npm audit --audit-level=high` runs in CI and the saved result is `docs/npm-audit.txt`. | `_shared/errors.ts`, `_shared/http.ts` |

## Failure handling

- Every service-to-service call has a 5 second timeout (`ServiceClient`). A timeout or a 5xx from another service becomes a friendly `502`, and the caller stays up.
- Claims keeps working for reads when Items is down; `GET /health` reports `DEGRADED` instead of failing.
- `systems-health` collects each service's answer separately, so one service being down shows as `DOWN` for that service only.
- A failed email never fails a claim: the claim is saved and the notification shows `failed`, `skipped` or `dry_run`.
- One bad request is a 4xx for that request only; unexpected errors return a generic 500 and are logged.

## Tradeoff we accepted

All three schemas live in one Postgres instance. Isolation is by schema, revoked privileges, service tokens and code, not by separate database servers. We chose this because it is simpler to run and costs nothing extra on one Supabase project, and a student team can still prove the boundary with `npm run check:boundaries`. The price is that a database-level failure takes every service down, and the shared instance would need splitting before real production scale.

## Enforcing the boundaries

`npm run check:boundaries` fails if a service's SQL touches a schema it does not own (Accounts → `accounts.*`, Items → `items.*`, Claims → `claims.*`). It runs in CI.

## Backend layering

`routes (index.ts)` → `service.ts` (rules and permissions) → `repository.ts` (SQL, parameterised) → `Database`. Shared classes in `_shared/`: `Router`, `Validator`, `AuthService`, `RateLimiter`, `ServiceClient`, `AuditService`, `StorageClient`, `EmailClient`, `signBody/verifySignature`, `AppError`.

## Main flow: report → verify → claim → approve → return

1. Member A reports an item (`POST /items`). It is `pending` and visible only to A and admins. A may add a photo.
2. An admin verifies it (`PATCH /items/:id/status`). It becomes public. Audit row `item.verify`.
3. Member B claims it (`POST /claims`). Claims checks the item through Items, stores the claim, then sends a signed webhook. The webhook asks Accounts for A's email and preference, and Resend emails A (or records "skipped").
4. An admin approves (`PATCH /claims/:id/decision`). Claims tells Items to set the item to `claimed`. Audit row `claim.approve`.
5. An admin marks it returned (`PATCH /items/:id/status`).

## Integrations

| # | Integration | Where |
|---|---|---|
| 1 | REST (full CRUD) | `items-service`, `claims-service`, `accounts-service` |
| 2 | RPC | `public.daily_summary()` via `rpc-daily-summary` |
| 3 | Webhook (signed, timestamped) | `claims-service` → `webhook-claim-created` |
| 4 | Third-party API | Resend email |

All four run live on the **/integrations** page.

## Administrator route structure

The administrator interface is mounted under `/admin` and uses the existing `RequireAdmin` guard based on `app_metadata.role`:

- `/admin/items`
- `/admin/claims`
- `/admin/users`
- `/admin/audit`
- `/admin/integrations`
- `/admin/status`

The old `/integrations` and `/status` URLs redirect administrators to the new routes. Members are redirected to `/dashboard` by `RequireAdmin`, so hiding navigation alone is not used as protection.

## Password and recovery flow

Registration and password-change screens use a 12-character minimum plus uppercase, lowercase, number and symbol requirements. Supabase Auth remains the password authority and source of password hashing. Hosted enforcement and redirect allow-list settings must also be configured in the Supabase Dashboard. Recovery uses `resetPasswordForEmail()` and `updateUser({ password })`; the reset page requires an active recovery session and reports expired or invalid links safely.

## Image processing

Item photo uploads are decoded and re-encoded server-side with pinned `imagescript@4.3.0`. Uploads are limited to 2 MB, 4096 pixels per side and 12,582,912 decoded pixels. Valid JPEG, PNG and WebP inputs are re-encoded; EXIF and other source metadata are not copied to the output. A random UUID filename is used for private Storage. Frontend preview validation is supplementary and does not replace server-side decoding.

## Known limits (say these before you are asked)

- All three schemas share one Postgres instance. The separation is by schema and by code, not by server.
- Account, item, and claim writes are rate-limited per function instance; examples include 30 account writes/minute, 60 item/claim writes/minute, 10 item uploads/minute, 10 claim creations/minute, and 3 test emails/minute. The in-memory counters reset when an instance restarts and do not coordinate across instances.
- A role change applies after the user logs in again, because the role is inside their token.
- CORS allows any origin because the application uses bearer tokens and does not use cookie-based authentication. Do not add credentialed cookie auth without revisiting this policy.
- Local observability limitation: the Vector container is restarting because its Docker host endpoint is unavailable. It was intentionally left unchanged; application services and local data remain intact.

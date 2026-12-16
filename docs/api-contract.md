# API contract

Base URL: `https://<project-ref>.supabase.co/functions/v1/<service>`. Send `Authorization: Bearer <access token>` on every route except `/health`. Bodies are JSON unless noted. Errors look like:

```json
{ "error": { "code": "validation_failed", "message": "Please check the fields and try again.", "details": { "title": "This field is required." }, "request_id": "..." } }
```

| Status | Meaning |
|---|---|
| 400 | Body is not valid JSON |
| 401 | No, bad or expired token (or bad service token / webhook signature) |
| 403 | Signed in, but not allowed |
| 404 | Not found, **or** not visible to you (another member's pending item or claim) |
| 405 | Wrong method (with `Allow` header) |
| 409 | Conflicts with current state (duplicate claim, wrong status step) |
| 413 | Body too large (JSON over 64 KB) |
| 422 | Validation failed (`details` names the fields) |
| 429 | Rate limited (with `Retry-After`) |
| 502 | A required service or provider is unavailable |

Lists are paginated: `?limit=` (1–50, default 20) and `?offset=`. They return `{ "items": [...], "page": { "limit", "offset", "total" } }` (claims use `"claims"`).

## items-service

| Method & path | Who | Success |
|---|---|---|
| `GET /health` | anyone | 200 `{service,status,database,ms}` |
| `GET /items?q=&type=&status=&category=&mine=true` | member (pending items: owner and admin only) | 200 |
| `POST /items` | member | 201 |
| `GET /items/:id` | member (see above) | 200 |
| `PATCH /items/:id` | owner while `pending`; admin always | 200 |
| `DELETE /items/:id` | owner while `pending`; admin always | 204 |
| `PATCH /items/:id/status` | admin | 200 |
| `PUT /items/:id/photo` (multipart, field `photo`) | owner while `pending`; admin | 200 |
| `DELETE /items/:id/photo` | same | 200 |
| `GET /audit` | admin | 200 |
| `GET /internal/items/:id` | service token | 200 |
| `PATCH /internal/items/:id/status` | service token, UUID `actor_id` and `claim_id` required | 200; idempotent for the same claim |

`POST /items` body: `{ "title": "Blue bottle", "type": "lost", "category": "Bottle", "location": "Library", "description": "" }`
Response: `{ "id", "owner_id", "title", "type", "category", "location", "description", "status": "pending", "photo_url": null, "created_at", "updated_at" }`

Status steps an admin can make: `pending→verified`, `verified→claimed|pending`, `claimed→returned|verified`. Anything else is 409.

Photos: JPEG, PNG or WebP, at most 2 MB, checked by the file's first bytes (not its name or Content-Type). Wrong type or size is 422. `photo_url` is a signed URL valid for 60 minutes; the storage path is never returned.

## claims-service

| Method & path | Who | Success |
|---|---|---|
| `GET /health` | anyone | 200 `{service,status,database,depends_on:{items,accounts},ms}` (`DEGRADED` if a dependency is down) |
| `POST /claims` | member (not on own item; item must be `verified`) | 201 with `notification: {status: sent\|skipped\|failed}` |
| `GET /claims?scope=mine\|received\|all&status=` | `all`: admin only | 200 |
| `GET /claims/:id` | claimant, item owner, admin | 200 |
| `PATCH /claims/:id` `{message}` | claimant while `pending` | 200 |
| `PATCH /claims/:id/decision` `{status: approved\|rejected}` | admin | 200 |
| `DELETE /claims/:id` | claimant while `pending`; admin always | 204 |
| `POST /claims/webhook-test` | member | 200 `{webhook:{status}}` |
| `POST /internal/items/:id/closed` | service token | 200 `{rejected}`; rejects pending claims and audits each automatic rejection |
| `GET /audit` | admin | 200 |

`POST /claims` body: `{ "item_id": "<uuid>", "message": "It has my initials on the lid." }`

## accounts-service

| Method & path | Who | Success |
|---|---|---|
| `GET /health` | anyone | 200 |
| `GET /me` | member | 200 `{id,full_name,role,notify_claim_email,email,created_at}` |
| `PATCH /me` `{full_name?, notify_claim_email?}` (boolean only) | member | 200 |
| `DELETE /me` | member | 204 |
| `POST /me/test-email` | member (3 per minute) | 200 `{sent:true,provider:"resend",provider_id}` |
| `GET /profiles?q=` | admin | 200 |
| `PATCH /profiles/:id/role` `{role}` | admin (not yourself) | 200 |
| `DELETE /profiles/:id` | admin (not yourself) | 204 |
| `GET /audit` | admin | 200 |
| `GET /internal/users/:id` | service token | 200 `{id,full_name,notify_claim_email,email}` |

## webhook-claim-created

`POST /` with header `x-webhook-signature: t=<unix seconds>,v1=<hex HMAC-SHA-256 of "<t>.<raw body>" using WEBHOOK_SECRET>`.
Body: `{ "event": "claim.created", "claim_id", "item_id", "item_title", "owner_id" }`.
Responses: 200 `{delivered:true}` or `{delivered:false,skipped:true,reason:"preference"}`; a repeated claim/event within five minutes returns the recorded outcome with `duplicate:true`. 401 for a missing, wrong, tampered or older-than-5-minutes signature; 413 for a body over 64 KiB; 422 for a bad body; 502 if the email provider fails.

## rpc-daily-summary

`GET /` (member) → 200 `{ "summary": { "total", "lost", "found", "returned", "awaiting_review", "reported_today" }, "source": "postgres function public.daily_summary()" }`

## systems-health

`GET /` (signed-in; gateway JWT check on) → `{ "system": "OK|DEGRADED", "services": [{ "service", "status", "ms" }] }`

## Sample requests and responses

`$B` = `https://<project-ref>.supabase.co/functions/v1`, `$T` = a user's access token, `$ADMIN` = an admin's access token, `$SVC` = the service token (server-to-server only). `<id>` values are UUIDs. Every error uses the envelope at the top of this file.

### items-service

```http
GET $B/items-service/health
200 {"service":"items","status":"OK","database":"OK","ms":12}

GET $B/items-service/items?type=lost&q=bottle&limit=20&offset=0      (Authorization: Bearer $T)
200 {"items":[{"id":"<id>","owner_id":"<id>","title":"Blue bottle","type":"lost","category":"Bottle","location":"Library","description":"","status":"verified","photo_url":null,"created_at":"2026-12-01T08:00:00Z","updated_at":"2026-12-01T08:00:00Z"}],"page":{"limit":20,"offset":0,"total":1}}

POST $B/items-service/items            {"title":"Blue bottle","type":"lost","category":"Bottle","location":"Library","description":""}
201 {"id":"<id>","owner_id":"<id>","title":"Blue bottle","type":"lost","category":"Bottle","location":"Library","description":"","status":"pending","photo_url":null,"created_at":"...","updated_at":"..."}
422 {"error":{"code":"validation_failed","message":"Please check the fields and try again.","details":{"title":"This field is required."},"request_id":"..."}}

GET $B/items-service/items/<id>
200 { ...same item shape... }          404 for another member's pending item

PATCH $B/items-service/items/<id>      {"title":"Blue bottle (edited)","type":"lost","category":"Bottle","location":"Library","description":"Initials on the lid"}
200 { ...updated item... }             403/409 when not the owner or no longer pending

DELETE $B/items-service/items/<id>
204 (no body)

PATCH $B/items-service/items/<id>/status        (admin)   {"status":"verified"}
200 { ...item with "status":"verified" }          409 for a step that is not allowed

PUT $B/items-service/items/<id>/photo           multipart/form-data, field "photo" (JPEG/PNG/WebP, max 2 MB)
200 { ...item with "photo_url":"https://...signed-url (60 min)" }          422 wrong type or too large

DELETE $B/items-service/items/<id>/photo
200 { ...item with "photo_url":null }

GET $B/items-service/audit                      (admin)
200 {"entries":[{"id":"<id>","actor_id":"<id>","action":"item.verify","target_id":"<id>","meta":{"to":"verified"},"created_at":"..."}],"page":{"limit":20,"offset":0,"total":1}}

GET $B/items-service/internal/items/<id>        (x-service-token: $SVC)
200 { ...item... }                              401 without the service token

PATCH $B/items-service/internal/items/<id>/status   (x-service-token: $SVC)   {"status":"claimed","actor_id":"<id>","claim_id":"<id>"}
200 { ...item with "status":"claimed" }         repeating the same claim_id returns the same result
```

### claims-service

```http
GET $B/claims-service/health
200 {"service":"claims","status":"OK","database":"OK","depends_on":{"items":"OK","accounts":"OK"},"ms":40}
200 {"service":"claims","status":"DEGRADED","database":"OK","depends_on":{"items":"DOWN","accounts":"OK"},"ms":5003}      a dependency is down; Claims itself keeps answering

POST $B/claims-service/claims          {"item_id":"<id>","message":"It has my initials on the lid."}
201 {"id":"<id>","item_id":"<id>","item_title":"Blue bottle","item_owner_id":"<id>","claimant_id":"<id>","claimant_name":"Ana","message":"It has my initials on the lid.","status":"pending","created_at":"...","updated_at":"...","notification":{"status":"sent"}}
409 duplicate claim or item not verified       403 own item       502 items-service unreachable (friendly message)

GET $B/claims-service/claims?scope=mine&status=pending&limit=20
200 {"claims":[{ ...claim shape... }],"page":{"limit":20,"offset":0,"total":1}}      scope=all needs admin (403 otherwise)

GET $B/claims-service/claims/<id>
200 { ...claim... }                             404 if not the claimant, the item owner or an admin

PATCH $B/claims-service/claims/<id>    {"message":"Also has a dent near the base."}
200 { ...claim with the new message }           409 once the claim is decided

PATCH $B/claims-service/claims/<id>/decision    (admin)   {"status":"approved"}
200 { ...claim with "status":"approved" }       the item becomes "claimed"; an audit row is written

DELETE $B/claims-service/claims/<id>
204 (no body)

POST $B/claims-service/claims/webhook-test      {}
200 {"webhook":{"status":"sent"}}               status is sent | skipped | dry_run | failed

POST $B/claims-service/internal/items/<id>/closed     (x-service-token: $SVC)   {}
200 {"rejected":2}

GET $B/claims-service/audit                     (admin)
200 {"entries":[{"id":"<id>","actor_id":"<id>","action":"claim.approve","target_id":"<id>","meta":{"item_id":"<id>"},"created_at":"..."}],"page":{"limit":20,"offset":0,"total":1}}
```

### accounts-service

```http
GET $B/accounts-service/health
200 {"service":"accounts","status":"OK","database":"OK","ms":9}

GET $B/accounts-service/me
200 {"id":"<id>","full_name":"Ana Cruz","role":"member","notify_claim_email":true,"email":"ana@example.edu","created_at":"..."}

PATCH $B/accounts-service/me           {"full_name":"Ana M. Cruz","notify_claim_email":false}
200 { ...profile... }                           422 if notify_claim_email is not a boolean

DELETE $B/accounts-service/me
204 (no body)

POST $B/accounts-service/me/test-email          {}
200 {"sent":true,"provider":"resend","provider_id":"<resend-id>"}          429 after 3 per minute

GET $B/accounts-service/profiles?q=ana          (admin)
200 {"profiles":[{"id":"<id>","full_name":"Ana Cruz","role":"member","created_at":"...","email":"ana@example.edu"}],"page":{"limit":20,"offset":0,"total":1}}

PATCH $B/accounts-service/profiles/<id>/role    (admin)   {"role":"admin"}
200 { ...profile with "role":"admin" }          the user must log in again; 403 when changing yourself

DELETE $B/accounts-service/profiles/<id>        (admin)
204 (no body)

GET $B/accounts-service/audit                   (admin)
200 {"entries":[{"id":"<id>","actor_id":"<id>","action":"profile.role_change","target_id":"<id>","meta":{"role":"admin"},"created_at":"..."}],"page":{"limit":20,"offset":0,"total":1}}

GET $B/accounts-service/internal/users/<id>     (x-service-token: $SVC)
200 {"id":"<id>","full_name":"Ana Cruz","notify_claim_email":true,"email":"ana@example.edu"}
```

### webhook-claim-created

```http
POST $B/webhook-claim-created
x-webhook-signature: t=1764662400,v1=<hex HMAC-SHA-256 of "1764662400.<raw body>">
{"event":"claim.created","claim_id":"<id>","item_id":"<id>","item_title":"Blue bottle","owner_id":"<id>"}
200 {"delivered":true}
200 {"delivered":false,"skipped":true,"reason":"preference"}
200 {"duplicate":true, ...the recorded outcome}          same claim and event within 5 minutes

POST $B/webhook-claim-created          (no x-webhook-signature)
401 {"error":{"code":"unauthorized","message":"...","request_id":"..."}}
```

### rpc-daily-summary

```http
GET $B/rpc-daily-summary               (Authorization: Bearer $T)
200 {"summary":{"total":4,"lost":2,"found":2,"returned":1,"awaiting_review":1,"reported_today":1},"source":"postgres function public.daily_summary()"}
401 without a token
```

### systems-health

```http
GET $B/systems-health                  (Authorization: Bearer $T)
200 {"system":"OK","services":[{"service":"accounts","status":"OK","ms":11},{"service":"items","status":"OK","ms":10},{"service":"claims","status":"OK","ms":25}]}
200 {"system":"DEGRADED","services":[...,{"service":"items","status":"DOWN","ms":5000}]}      one service down; the answer still arrives
```

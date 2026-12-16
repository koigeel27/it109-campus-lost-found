# Demo guide (about 8 minutes)

Before you start: confirm the **hosted** project has a real `RESEND_API_KEY` and no `EMAIL_DRY_RUN` (a dry run sends nothing and counts as a faked integration), run `npm run scan:history` once more, and work only from branch `emfv1-pmssystems`; never push to `main`. Then warm up (open /status and click **Check system** once, because the first call after a deploy is slow), log in as an admin in one browser and as a member in a private window, and keep Supabase → Edge Functions → Logs open. If anything is `DEGRADED`, fix it first.

## Run of show

1. **Diagram (30 s).** Show `docs/architecture-diagram.png`. "Three services, each with its own schema. The website only talks to the services. The services talk to each other over HTTP."
2. **Report and verify (1.5 min).** Member: Report an item with a photo. It shows only for the member. Admin: Admin → Items → Verify. Now the other member sees it. Point at the Audit log tab: `item.verify`.
3. **Claim, email, decide (1.5 min).** Second member opens the item, submits a claim. A toast says whether the owner was emailed. Admin: Admin → Claims → Approve. The item shows Claimed. Admin: Mark returned.
4. **/integrations (2 min).** Run all four panels: REST (201, 200, 200, 204), RPC (numbers come from Postgres), Webhook (signed = sent; "Call without signature" = 401), Email (a real message arrives).
5. **Security (1.5 min).** Run `npm run security` in a terminal, or show a saved run. Then by hand: as member B, open a URL of member A's pending item (404 page); type `<script>alert(1)</script>` as a title and show it as text.
6. **Break it (1 min).** Undeploy or break `items-service`. /status → **Check claims chain**: Claims is DEGRADED, Items is DOWN, Accounts is OK. Restore and show OK.
7. **Close (30 s).** "Limits: one shared Postgres and per-instance in-memory rate limits. Approval spans two services with compensation and idempotent retries; compensation can still fail if a dependency is unavailable."

If something fails live, do not debug on stage. Say what you expected and show your backup screenshot.

## Questions to expect

- **Why can't the browser read the tables?** RLS is on with no policies, and privileges are revoked from `anon` and `authenticated`. Only Edge Functions connect, with the database URL.
- **How do you know who is an admin?** `app_metadata.role` in the token, checked by `AuthService` on every request. Users cannot edit `app_metadata`.
- **What stops SQL injection?** Every query uses `$1, $2` parameters. Search wildcards are escaped.
- **What stops XSS?** React escapes output; text is shown as text. There is no `dangerouslySetInnerHTML`.
- **How are uploads checked?** Size ≤ 2 MB, and the file's first bytes must be JPEG, PNG or WebP. The name and Content-Type are ignored. The bucket is private; the browser gets 60-minute signed URLs.
- **How is the webhook protected?** HMAC-SHA-256 over `timestamp.body`, a 5-minute window, constant-time compare, and it fails closed if the secret is missing.
- **Where are secrets?** In Supabase secrets, read by functions only. `npm run scan:secrets` and CI check the repo and the built bundle.
- **What happens if Items is down?** Claims answers `DEGRADED` and names the failed dependency. Accounts keeps working.
- **What happens when an item is deleted?** The Claims service rejects its pending claims and audits each rejection. The call is best-effort across services, so an unavailable Claims service can leave a pending claim behind.
- **Biggest weakness?** Cross-service operations are not one distributed transaction; retries and compensation reduce inconsistent states, but a failed compensation still needs operational recovery.

# Submission and demo checklist

Tick every box before the demo. Items marked **[rubric]** come straight from the IT 109 rubric.

## Rule: never push to `main`
- [ ] Everyone ran `npm run hooks:install`. All work goes on feature branches and PRs into `emfv1-pmssystems`. The repo owner enabled branch protection on `main`.

## Day before: repo and secrets (Security part 3 = 5 pts)
- [ ] `npm run scan:history` passes inside the real clone (all branches). **If it fails: rotate that key first**, then continue. [rubric]
- [ ] `npm run scan:secrets` passes. [rubric]
- [ ] `npm run check:boundaries` passes (no service reads another service's schema). [rubric]
- [ ] `.env`, `supabase/.env.local` and `supabase/.temp/` are not tracked: `git ls-files | grep -E "\.env|\.temp"` shows only `.env.example`.
- [ ] Hosted `SERVICE_TOKEN` and `WEBHOOK_SECRET` differ from the local ones. Never send the project zip to anyone.
- [ ] Instructor is added as a repo collaborator. [rubric]

## Day before: fresh clone (Running app = 15 pts)
- [ ] On a clean folder: `git clone` → `npm ci` → copy `.env.example` → `npm run dev` works using the README only. [rubric]
- [ ] Hosted database has migrations `001`–`007` and every table shows `rowsecurity = true`. [rubric]
- [ ] All six Edge Functions are deployed from the current code (`npx supabase functions deploy`).
- [ ] `https://<ref>.supabase.co/functions/v1/items-service/health` returns `"status":"OK","database":"OK"`.
- [ ] Storage bucket `item-photos` exists and is private.
- [ ] One admin account and two member accounts exist (User A, User B) for the security tests.
- [ ] `npm audit --audit-level=high` shows no high or critical issues; save the output to `docs/npm-audit.txt`. [rubric]
- [ ] `npm test`, `npm run build`, `npm run test:functions` (or `:node`) all pass.

## Day before: live suites (finishes STATUS.md Phase 4)
- [ ] Start the local stack, then `npx supabase functions serve --env-file supabase/.env.local`.
- [ ] Put the six test-account variables in `.env.test.local`, then `npm run smoke` and `npm run security` both pass.
- [ ] Update `STATUS.md` to say Phase 4 passed.

## Integrations must be REAL on demo day (API = 30 pts)
- [ ] Hosted project has a real `RESEND_API_KEY`; `EMAIL_DRY_RUN` is **not** set. The test email actually arrives. A dry run counts as a faked integration (0 pts). [rubric]
- [ ] If using the default sender `onboarding@resend.dev`, the receiving address is the one on your Resend account (or verify a domain).
- [ ] On `/integrations`: REST sequence all PASS, RPC returns the summary, signed webhook shows SENT, unsigned call shows 401, test email shows SENT.

## Security tests the instructor will run (25 pts); rehearse each
- [ ] As User A, open User B's item ID (a pending one) → 404.
- [ ] Call an API with no token → 401; with an expired token → 401.
- [ ] Type `' OR 1=1 --` and `<script>alert(1)</script>` into the item form → saved as plain text, no alert, no SQL error.
- [ ] Call the webhook URL without `x-webhook-signature` → 401.
- [ ] Search the repo and Git history for keys → nothing (`npm run scan:history`).
- [ ] Open dev tools → Sources: only the project URL and the publishable key appear.

## Questions every member should be able to answer
- Why microservices for this system? **Tradeoff to name:** the three schemas share one Postgres instance, so isolation is by schema, privileges and code, not by server; in exchange we avoid running and paying for three databases.
- What happens if Items goes down while someone files a claim? (Claims returns a friendly 502; Accounts and the rest keep working.)
- Who built which service, and how do you test it (Postman or Thunder Client, plus `npm run smoke`)?
- Why is the role read from `app_metadata`, and why does a role change need a new login?
- How does the webhook stop forged and replayed calls? (HMAC-SHA-256 over timestamp and body; reject if older than 5 minutes.)

## GitHub workflow (1 pt)
- [ ] Feature branches, merged through reviewed pull requests, with commits from every member. [rubric]

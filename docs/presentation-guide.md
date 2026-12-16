# Presentation guide

Fill in the member names. Each member explains only what they can defend. Do not claim a part for someone who did not build or review it.

| Member | Part they explain | Key files |
|---|---|---|
| MEMBER_1 | Accounts: profiles, roles, preference, email test | `accounts-service/`, `features/accounts/`, `features/auth/` |
| MEMBER_2 | Items: CRUD, status workflow, photos, RPC | `items-service/`, `features/items/`, `rpc-daily-summary/` |
| MEMBER_3 | Claims: claims, decisions, webhook, email | `claims-service/`, `webhook-claim-created/`, `features/claims/` |
| Whoever owns it | Security, docs and the folder structure | `_shared/`, `scripts/`, `docs/`, `src/` layout |

Each person should have commits for their own part, be able to open one request end to end (screen → `ApiClient` → route → service class → repository → SQL), and answer the questions in `demo-guide.md`.

## Rubric map (where to point)

| Rubric area | Point at |
|---|---|
| Working app, full CRUD on every module | Items, Claims, Accounts screens; `docs/api-contract.md` |
| Folder structure | `src/app features shared lib` |
| Four integrations | `/integrations` page |
| Security | `docs/security-test-plan.md`, `npm run security`, `npm run scan:secrets` |
| Documentation | `README.md`, `docs/` |

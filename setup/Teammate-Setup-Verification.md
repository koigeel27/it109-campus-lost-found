# IT-109 teammate setup verification

Use this checklist during a teammate's first setup. Do not collect or share secrets.

| Check | Expected result | Pass |
|---|---|---|
| Git | `git --version` prints a version | [ ] |
| Node | Node.js 22 LTS is active | [ ] |
| Docker | Docker Desktop engine is running; `docker info` succeeds | [ ] |
| Repository | Correct approved branch checked out | [ ] |
| Dependencies | `npm ci` completes | [ ] |
| Supabase CLI | `npx --yes supabase@latest --version` succeeds | [ ] |
| Local stack | `npx --yes supabase@latest start` succeeds | [ ] |
| Supabase status | Local API/DB/Studio endpoints are shown | [ ] |
| Database | Migrations initialized using approved local-only procedure | [ ] |
| Frontend env | Local API URL + local anon key; no backend secrets | [ ] |
| Edge Functions | Expected local runtime confirmed and functions reachable | [ ] |
| Email safety | Dry-run effective before notification tests | [ ] |
| Frontend | `npm run dev` opens the app | [ ] |
| Hosted safety | No `db push`, `functions deploy`, or hosted secret changes | [ ] |

## If a check fails
Record:
- Which numbered step failed.
- Exact command entered.
- Complete error text.
- Node, npm, Docker, and Supabase CLI versions.
- Whether Docker Desktop says the engine is running.

Redact tokens, keys, passwords, and `.env` values before sharing diagnostic output.

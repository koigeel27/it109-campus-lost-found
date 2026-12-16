# Phase 0 Baseline Report

Date: 2026-12-01

## Repository match

The repository matches the described structure: `src/`, `supabase/functions/`, `supabase/migrations/`, `scripts/`, and `docs/` are present. The function folders include `_shared`, `_tests`, the three requested services, `webhook-claim-created`, `rpc-daily-summary`, and `systems-health`. The rubric file `docs/rubric.pdf` is **MISSING**. The checked-out workspace is **not a Git repository**: Git commands return `fatal: not a git repository (or any of the parent directories): .git`.

## Command results

| Command | Status | Real output / first error |
|---|---|---|
| `npm ci` | PASS | `added 113 packages in 15s` |
| `npm run scan:secrets` | PASS | `Secret scan passed: no private keys, .env ignored, browser code clean.` |
| `npm test` | PASS | `Test Files 7 passed (7); Tests 31 passed (31); Duration 4.56s` |
| `npm run build` | PASS | `vite v8.4.0 ... ✓ built in 360ms` |
| `npm audit --audit-level=high` | FAIL | `npm error audit endpoint returned an error` — registry request failed with `ECONNRESET` |
| `deno --version ; deno check supabase/functions/*/index.ts` | NOT RUN | `deno` is not recognized as a cmdlet or external command |
| `npm run test:functions` | NOT RUN | The script could not start Deno: `'deno' is not recognized as an internal or external command` |
| `npm run test:functions:node` | PASS | `tests 58; pass 58; fail 0` |
| `git status` | NOT RUN | `fatal: not a git repository (or any of the parent directories): .git` |
| `git ls-files \| findstr /i "\.env"` | NOT RUN | `fatal: not a git repository (or any of the parent directories): .git` |
| `git log --all --oneline -- .env` | NOT RUN | `fatal: not a git repository (or any of the parent directories): .git` |
| `git log --all -p -S"service_role" --oneline` | NOT RUN | `fatal: not a git repository (or any of the parent directories): .git` |
| `git log --all -p -S"sb_secret" --oneline` | NOT RUN | `fatal: not a git repository (or any of the parent directories): .git` |
| `git log --all -p -S"RESEND" --oneline` | NOT RUN | `fatal: not a git repository (or any of the parent directories): .git` |

## Phase gate

NOT RUN items are recorded with explicit reasons. `docs/baseline-report.md` exists and every row has real output or a stated reason.

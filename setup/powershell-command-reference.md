# IT-109 PowerShell Command Reference

> Commands below assume PowerShell and a repository clone. Run project
> commands from the repository root unless stated otherwise. Verify the
> branch and target before commands that change state.

## Navigate and inspect

``` powershell
# Go to the project (change this path if your clone is elsewhere)
Set-Location "$HOME\Downloads\it109_emfv1"

# Show current directory
Get-Location

# Verify repository root and branch
git rev-parse --show-toplevel
git branch --show-current

# Inspect working-tree changes
git status --short --branch

# Show recent commits
git log -5 --oneline
```

## Install dependencies and run frontend

``` powershell
npm ci
npm run dev
npm test
npm run build
```

Stop a running dev server with `Ctrl+C`.

## Supabase CLI through npx

The project's previous workflow used `npx --yes supabase@latest`,
because the `supabase` command was not necessarily installed globally or
on PATH.

``` powershell
# Show CLI help
npx --yes supabase@latest --help

# Start local stack (Docker must be running)
npx --yes supabase@latest start

# Show local URLs, keys and service status
npx --yes supabase@latest status

# Serve Edge Functions locally with the documented env file
npx --yes supabase@latest functions serve --env-file supabase/.env.local

# Stop local stack
npx --yes supabase@latest stop
```

`supabase db reset` is destructive to the local database. Only use it
when intentionally recreating disposable local state:

``` powershell
npx --yes supabase@latest db reset
```

Do not use local reset commands with a hosted database target.

## Docker checks

``` powershell
docker --version
docker info
docker ps
```

If `docker info` cannot connect to the daemon, open Docker Desktop and
wait for the engine to start.

## Deno and Node checks

``` powershell
node --version
npm --version
deno --version
```

If `deno` is not recognized, install Deno or repair PATH, then open a
new PowerShell window.

## Backend and repository checks

``` powershell
npm run test:functions:node
npm run test:functions
npm run scan:secrets
npm run scan:history
npm run check:boundaries
npm audit --audit-level=high
```

Use `npm run` to list scripts actually defined in the checked-out
branch. If a command is absent, do not invent a replacement; inspect
`package.json`.

## Local test suites --- side effects

``` powershell
npm run smoke
npm run security
```

Only run against the local loopback Supabase stack with dedicated local
test accounts. These suites can create records, claims, photos, and
audit/webhook history. Inspect the scripts and verify cleanup and
effective email dry-run configuration before running.

## Environment file helpers

``` powershell
# Create frontend env file from example, only if it does not already exist
if (-not (Test-Path .env)) { Copy-Item .env.example .env }

# Open frontend env file locally
notepad .env

# Check whether .env is ignored by Git (does not reveal its contents)
git check-ignore .env

# Open local Edge Function env file if present
if (Test-Path supabase/.env.local) { notepad supabase/.env.local }
```

Do not print or paste secret values into chat. Do not use `Get-Content`
on secret files when capturing terminal output.

## Useful safe checks

``` powershell
# Check whether common local ports are listening
Test-NetConnection 127.0.0.1 -Port 54321
Test-NetConnection 127.0.0.1 -Port 54323
Test-NetConnection 127.0.0.1 -Port 5173

# Check whitespace errors in tracked diffs
git diff --check

# See unstaged changes
git diff --stat

# See staged changes
git diff --cached --stat
```

## Hosted operations --- require explicit approval

These are not routine local setup shortcuts:

``` powershell
npx --yes supabase@latest login
npx --yes supabase@latest link --project-ref YOUR_PROJECT_REF
npx --yes supabase@latest functions deploy --project-ref YOUR_PROJECT_REF
```

Linking configures the local CLI to target a hosted project for some
operations. Deployment changes hosted functions. Hosted SQL, migration
pushes, secret changes and dashboard changes also affect shared
resources. Confirm project reference and obtain approval before
proceeding.

## Optional PowerShell convenience function

This is a temporary function for the current PowerShell window only. It
does not modify your PowerShell profile:

``` powershell
function cdit109 { Set-Location "$HOME\Downloads\it109_emfv1" }
```

Then use:

``` powershell
cdit109
```

Change the path in the function if your clone is stored elsewhere.

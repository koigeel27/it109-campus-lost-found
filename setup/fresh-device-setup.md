# IT-109 Campus Lost & Found --- Fresh Windows Device Setup

> **Status: Draft setup guide.** This guide is based on the supplied
> project README and previously verified project workflow. Before using
> it for a graded setup or hosted deployment, confirm every item marked
> **NEEDS MANUAL CONFIRMATION** against the current
> `feature/final-submission` repository. This document does not
> authorize hosted changes.

## 1. Choose your setup path

There are two different ways to run the project:

-   **Path A --- Local development:** Docker runs a local Supabase
    stack, local database, local Storage and local Edge Functions. This
    is the recommended path for learning, testing and demonstrations.
-   **Path B --- Existing hosted Supabase:** The frontend and/or CLI
    connects to the team's existing Supabase project. Commands that
    apply migrations, set secrets or deploy functions can change shared
    hosted resources. Do not perform those steps without the project
    owner's explicit approval.

Do not mix local and hosted URLs or credentials.

## 2. Install and verify prerequisites

Use PowerShell.

### 2.1 Git

Install Git for Windows from https://git-scm.com/download/win, then open
a new PowerShell window:

``` powershell
git --version
```

Expected: a Git version is printed.

### 2.2 Node.js and npm

The supplied README specifies **Node.js 22 LTS**. Confirm that this is
still the supported version in the target branch before installing a
different version.

Install Node.js 22 LTS from https://nodejs.org/, then verify:

``` powershell
node --version
npm --version
```

Expected: Node reports a `v22.x` version and npm prints its version.

### 2.3 Docker Desktop

Install Docker Desktop from
https://www.docker.com/products/docker-desktop/. Start Docker Desktop
and wait until its engine is running.

``` powershell
docker --version
docker info
```

Expected: the Docker client version prints and `docker info` completes
without a daemon connection error.

If `docker info` says it cannot connect to the daemon, start Docker
Desktop, wait for the engine, and retry. Do not continue to local
Supabase startup until Docker is healthy.

### 2.4 Deno

The README documents Deno as the native backend test runtime. Install it
from https://deno.com/ and open a new PowerShell window:

``` powershell
deno --version
```

If Deno is not on PATH, reopen the terminal or follow Deno's Windows
PATH instructions. The repository may also support Node-based backend
tests; see the test section.

## 3. Clone the correct repository and branch

The supplied README's fresh-clone example checks out `emfv1-pmssystems`.
The verified working branch for the current development work is
`feature/final-submission`. Confirm with the project owner/instructor
which branch is the intended handoff branch before cloning.

Example for the verified development branch:

``` powershell
Set-Location $HOME\Downloads
git clone https://github.com/Caeilanlightwood77/it109_emfv1.git
Set-Location .\it109_emfv1
git switch feature/final-submission
git status --short --branch
```

**NEEDS MANUAL CONFIRMATION:** Verify that `feature/final-submission`
exists on the remote and contains the intended handoff state. Do not
assume the README's `emfv1-pmssystems` branch and the development branch
are interchangeable.

## 4. Install project dependencies

From the repository root:

``` powershell
npm ci
```

Expected: dependencies install from the lockfile without errors.

If `npm ci` fails, capture the complete error and check Node version,
network access, and whether `package-lock.json` is present. Do not
replace it with `npm install` without understanding why the lockfile
install failed.

## 5. Configure the frontend environment

Create the local environment file:

``` powershell
Copy-Item .env.example .env
notepad .env
```

The README identifies these browser variables:

``` dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

For **Path A**, use the local Supabase API URL and the local
publishable/anon key printed by the local Supabase status command. For
**Path B**, use the intended hosted project's URL and publishable key,
obtained privately from the project owner or Supabase dashboard.

Never put a service-role key, database password, `SERVICE_TOKEN`,
`WEBHOOK_SECRET`, or `RESEND_API_KEY` in the frontend `.env`.

The supplied README says `.env` is git-ignored and only `.env.example`
is committed. Verify this before entering credentials:

``` powershell
git check-ignore .env
```

Expected: `.env` is reported as ignored. If it is not ignored, stop and
resolve the ignore configuration before adding secrets.

## 6. Path A --- Start local Supabase with Docker

Run these commands from the repository root.

### 6.1 Confirm Docker

``` powershell
docker info
```

### 6.2 Start the local Supabase stack

``` powershell
npx --yes supabase@latest start
```

The first run may download container images and take several minutes.

### 6.3 Inspect local service URLs and keys

``` powershell
npx --yes supabase@latest status
```

Use the API URL and anon/publishable key shown by this command to
populate `.env`. Treat local service-role keys and database credentials
as secrets even though they are local.

The supplied README and prior project workflow identify the usual local
endpoints as:

-   Supabase API: `http://127.0.0.1:54321`
-   Supabase Studio: `http://127.0.0.1:54323`
-   Frontend dev server: `http://localhost:5173`

**NEEDS MANUAL CONFIRMATION:** Verify actual ports and output from
`supabase status`; do not rely on remembered defaults if the local
configuration differs.

### 6.4 Apply migrations to the local database

For a fresh local database, the Supabase CLI reset workflow applies
repository migrations. This command is destructive to the **local**
database: it drops and recreates local database state.

Only run it when the local stack is disposable and contains no data you
need:

``` powershell
npx --yes supabase@latest db reset
```

Review the output and confirm all migrations complete. The repository
README lists migrations `001` through `007`; verify the actual migration
directory before relying on that range.

Do not run this command against a hosted project. Do not use a hosted
database connection string for this local reset.

**Seed data:** The README mentions manual SQL files
`supabase/manual/first-admin.sql` and `supabase/manual/demo-rows.sql`.
They are not automatically safe to execute. Inspect each file and follow
the project owner's instructions before running either.
`first-admin.sql` requires changing the email to the intended account.

### 6.5 Serve Edge Functions locally

The README documents that the local Edge Runtime must receive
`EMAIL_DRY_RUN=true` for safe email testing. It also warns that setting
this in `supabase/.env.local` alone may not affect an already-running
runtime.

Create or inspect `supabase/.env.local` without sharing its contents.
Configure only the variables required by the current function code and
use local-only values. Confirm `EMAIL_DRY_RUN=true` for local testing.

Then, in a dedicated PowerShell window, run:

``` powershell
npx --yes supabase@latest functions serve --env-file supabase/.env.local
```

Keep this process running while testing. Do not add `--no-verify-jwt`;
the repository's local configuration expects gateway JWT verification
for `systems-health`.

**NEEDS MANUAL CONFIRMATION:** Inspect current function code and
`supabase/config.toml` to confirm the complete local function
environment and whether all functions are served by this command. Do not
assume a dry-run setting is effective merely because it exists in a
file.

### 6.6 Start the frontend

Open another PowerShell window in the repository root:

``` powershell
npm run dev
```

Open the URL printed by Vite, usually `http://localhost:5173`.

## 7. Path B --- Connect to an existing hosted Supabase project

This path may affect shared resources.

1.  Confirm the exact Supabase project with the project owner.
2.  Sign in to the Supabase dashboard and verify the project name and
    reference.
3.  Obtain the hosted project URL and publishable key privately.
4.  Put only those two public values in the local frontend `.env`.
5.  Do not run migrations, set secrets, deploy functions, or change
    Storage/auth settings without explicit authorization.

The README's hosted deployment sequence includes migrations, a private
`item-photos` Storage bucket, Edge Function secrets, function
deployment, an email password policy and first-admin setup. Those are
**administrative deployment steps**, not ordinary fresh-device setup.
Follow the current deployment owner's approved runbook; do not repeat
them just to launch another developer's frontend.

The README's example deployment command is:

``` powershell
npx supabase@latest login
npx supabase@latest functions deploy --project-ref YOUR_PROJECT_REF
```

**WARNING:** `functions deploy` changes the hosted project. `db push`,
hosted SQL execution, secret changes and dashboard configuration changes
can also affect shared resources. Never run them without approval.

## 8. Run project checks

From the repository root:

``` powershell
npm test
npm run build
npm run test:functions:node
```

If Deno is installed, the README also documents:

``` powershell
npm run test:functions
```

Run the exact scripts defined by the current `package.json`; this guide
does not assert a particular test count.

Additional repository checks listed in the README:

``` powershell
npm run scan:secrets
npm run scan:history
npm run check:boundaries
npm audit --audit-level=high
```

An audit command that cannot reach the npm registry is **inconclusive**,
not a clean audit.

## 9. Functional verification

Use dedicated local test accounts and the local stack for live
smoke/security tests. The README states that these suites create test
items, claims, photos and audit/webhook records; cleanup is expected to
remove created records/photos and restore notification preferences,
while audit and webhook history intentionally remain.

Before running them, inspect the current scripts and verify that the
target URL is loopback and that the effective Edge Runtime email setting
is dry-run:

``` powershell
npm run smoke
npm run security
```

Do not run these against a hosted project. Do not run them until you
understand their side effects and have dedicated local test accounts.

Manually verify: - Sign up and sign in. - Report and browse an item. -
Admin verification. - Submit and review a claim. - Approve/reject and
record return. - Profile/account features. - Integrations test page.

A passing mocked test is not proof that a live third-party integration
works. Do not use a real email test unless you explicitly intend to send
an email and have confirmed the effective environment.

## 10. Stop local services

When finished:

1.  Stop the Vite dev server with `Ctrl+C` in its terminal.
2.  Stop the local Functions serve process with `Ctrl+C`.
3.  Stop the local Supabase stack:

``` powershell
npx --yes supabase@latest stop
```

This stops local containers; it does not deploy or delete the hosted
project.

## 11. Security reminders

-   Never share `.env`, `supabase/.env.local`, `.env.test.local`,
    database passwords, access tokens, service-role keys, service
    tokens, webhook secrets or email API keys.
-   Never commit secret files.
-   Never paste secret values into screenshots, logs or reports.
-   Keep local and hosted project URLs separate.
-   Do not deploy or apply hosted migrations as part of ordinary setup.
-   Confirm the effective local email dry-run configuration before
    testing notifications.
-   Use dedicated local test accounts.
-   A successful local setup does not prove hosted deployment health.

## 12. Items to confirm before declaring this guide final

-   [ ] Correct branch for fresh-device handoff.
-   [ ] Current Node version requirement.
-   [ ] Actual local Supabase ports and status output.
-   [ ] Whether local `db reset` is the approved fresh-install migration
    procedure.
-   [ ] Complete Edge Function environment variables.
-   [ ] Whether the local function-serving command starts all required
    functions.
-   [ ] Effective `EMAIL_DRY_RUN` behavior.
-   [ ] Seed/demo-data procedure.
-   [ ] Current test script names and results.
-   [ ] Hosted deployment owner and approval process.

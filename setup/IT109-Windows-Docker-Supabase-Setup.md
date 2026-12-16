# IT-109 Campus Lost & Found System
## Fresh Windows Computer Setup Guide (Docker + Local Supabase + React/Vite)

**Purpose:** Help a teammate prepare a Windows computer, start the project's local Supabase environment through Docker, and run the frontend.

**Important:** This is a local-development guide. It is not permission to deploy functions, push migrations, or change the shared hosted Supabase project.

---

## 1. Understand what you are connecting

The project has two separate environments:

| Component | Where it runs | Purpose |
|---|---|---|
| React + Vite frontend | Windows | The website the teammate opens in a browser |
| Local Supabase | Docker containers | Local PostgreSQL, API, Auth, Storage, Edge Runtime, Studio, and supporting services |
| Hosted Supabase | Supabase cloud | Shared online project; separate from the local Docker environment |

For normal development, the frontend should connect to the **local** Supabase API, normally `http://127.0.0.1:54321`.

Docker Desktop must be running before the local Supabase stack can start.

### Local ports previously observed

These are the project's previously observed local defaults. Always confirm the actual ports shown by `supabase status` on your computer.

- Supabase API: `127.0.0.1:54321`
- PostgreSQL from Windows: `127.0.0.1:54322`
- Supabase Studio: `http://127.0.0.1:54323`
- Vite frontend: `http://localhost:5173`

Inside the Docker network, services may use the database hostname `db` and port `5432`. Do not use `db:5432` in a Windows browser or frontend `.env` file.

---

## 2. Install the prerequisites

Install these before cloning/running the project:

1. **Git for Windows** — https://git-scm.com/download/win
2. **Node.js 22 LTS** — https://nodejs.org/
3. **Docker Desktop for Windows** — https://www.docker.com/products/docker-desktop/
4. **Visual Studio Code** (recommended) — https://code.visualstudio.com/

### Docker Desktop first-time setup

1. Install Docker Desktop.
2. If the installer asks, use the WSL 2 backend.
3. Restart Windows if the installer requests it.
4. Open Docker Desktop.
5. Wait until Docker Desktop reports that the engine is running.
6. Keep Docker Desktop open while using local Supabase.

If Docker requests WSL installation or an update, follow the official Docker/Windows instructions and restart if required. Do not randomly change virtualization or BIOS settings; ask for help if the machine reports that virtualization is unavailable.

### Verify installations in PowerShell

Open **PowerShell** (not Command Prompt) and run:

```powershell
git --version
node --version
npm --version
docker --version
docker info
```

Expected:
- Each version command prints a version.
- `docker info` prints server/engine information, not a daemon connection error.
- The project README specifies Node.js 22 LTS. If `node --version` shows another major version, install/use Node 22 before troubleshooting project-specific errors.

If `docker info` says it cannot connect to the Docker daemon, open Docker Desktop and wait for the engine to finish starting.

---

## 3. Clone the project

Ask the project lead for the correct repository URL and access permissions. Do not guess the URL.

The current working branch identified for this project is `feature/final-submission`. The documented pull-request base is `emfv1-pmssystems`; those names serve different purposes. Confirm with the project lead before cloning if the team has since selected a different handoff branch.

Example:

```powershell
Set-Location $HOME\Documents
git clone --branch feature/final-submission <REPOSITORY_URL> it109
Set-Location .\it109
git branch --show-current
git status --short --branch
```

Replace `<REPOSITORY_URL>` with the repository URL supplied by the project lead.

The branch command should show the agreed working branch. Do not switch branches, merge, commit, push, or overwrite another teammate's changes as part of setup.

---

## 4. Install project dependencies

From the project root (`C:\...\it109`), run:

```powershell
npm ci
```

Use `npm ci` because it installs the exact dependency versions recorded in the lockfile. If it fails, keep the complete error output; do not delete the lockfile or run random cleanup commands.

---

## 5. Start the local Supabase stack with Docker

Make sure Docker Desktop is open and its engine is running.

In PowerShell, from the project root:

```powershell
npx --yes supabase@latest --version
npx --yes supabase@latest start
```

The CLI may take several minutes the first time because Docker must download the required images. Let it finish. Do not close Docker Desktop during startup.

Then check:

```powershell
npx --yes supabase@latest status
```

Record the local API URL, database URL/port, Studio URL, and anon key displayed by the status command. Do not post service-role keys, database passwords, or other secret values in group chats or screenshots.

Open Studio using the URL printed by `supabase status` (previously observed as `http://127.0.0.1:54323`).

### If the local stack is already running

Use:

```powershell
npx --yes supabase@latest status
```

Do not run `start` repeatedly or reset the database just because a teammate is unsure whether it is running.

### First-time database initialization

The repository contains SQL migrations under `supabase/migrations`. On a fresh local environment, follow the current README/project-lead instruction for applying them.

If the project lead confirms that the local database is disposable and should be rebuilt from the repository migrations, the command is:

```powershell
npx --yes supabase@latest db reset
```

**WARNING:** `db reset` drops and recreates the local Supabase database, then reapplies migrations (and configured seed data, if any). It is destructive to data in that local database. Never use it against hosted Supabase, and never run it if you have local data you need to preserve. Do not assume a seed file exists.

---

## 6. Configure the frontend to use LOCAL Supabase

Check whether the repository already has a `.env.example` and follow its variable names. Create the local frontend `.env` from that example:

```powershell
Copy-Item .env.example .env
notepad .env
```

Set the frontend values using the **local** API URL and anon key printed by `supabase status`.

Typical values are:

```dotenv
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=PASTE_THE_LOCAL_ANON_KEY_FROM_SUPABASE_STATUS
```

Use the actual variable names already expected by the project's frontend. Do not add guessed variables.

Important:
- Use the local anon key from your own `supabase status` output.
- Do not put `SERVICE_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, `WEBHOOK_SECRET`, `RESEND_API_KEY`, database passwords, or any other backend secret in a `VITE_` variable.
- Vite exposes `VITE_` variables to browser code. Only public frontend configuration belongs there.
- Keep `.env` out of Git. Do not commit it or share its contents.

---

## 7. Configure backend-only local environment variables

The project README identifies backend-only settings including:

- `SERVICE_TOKEN`
- `WEBHOOK_SECRET`
- `RESEND_API_KEY`
- `EMAIL_FROM`
- `EMAIL_DRY_RUN`

The project has used `supabase/.env.local` for local function environment configuration. Ask the project lead for the approved teammate setup method and values. Do not copy credentials from another teammate's machine or put secrets in source files.

For local development, email must remain in dry-run mode unless the project lead explicitly authorizes a safe test and confirms the running Edge Runtime has actually received the dry-run setting.

The previously documented command is:

```powershell
npx --yes supabase@latest functions serve --env-file supabase/.env.local
```

Use this only when the current project instructions require this serving mode. The command's availability was verified with the Supabase CLI, but the exact environment injection and interaction with an already-running Docker Edge Runtime must be confirmed for the current project setup. Do not assume that editing `.env.local` changes an already-running function process.

Never call notification/email test endpoints until the effective runtime configuration is verified as dry-run.

---

## 8. Run the frontend

Open a second PowerShell window. Keep Docker/Supabase running in the first window.

From the project root:

```powershell
npm run dev
```

Open the local address Vite prints, usually:

```text
http://localhost:5173
```

The frontend should connect to the local Supabase API, not the hosted project, when using the local `.env`.

If you change `.env`, stop and restart Vite so it reloads the environment variables.

---

## 9. Quick connection checks

Run these from the project root:

```powershell
npx --yes supabase@latest status
Test-NetConnection 127.0.0.1 -Port 54321
Test-NetConnection 127.0.0.1 -Port 54322
Test-NetConnection 127.0.0.1 -Port 54323
```

A successful TCP test shows `TcpTestSucceeded : True`. A port may differ if the local Supabase configuration has been changed; trust the actual `supabase status` output and project config.

Then:
1. Open Supabase Studio using the URL shown by `supabase status`.
2. Open the Vite URL.
3. Test only the mid-phase-approved features and test accounts.
4. Do not use real personal data or trigger real email notifications during setup.

---

## 10. Local Supabase versus hosted Supabase

**Starting local Supabase does not require linking to the hosted project.** Local development can run with Docker and the repository's local configuration.

If the project lead specifically asks you to link the CLI to the shared hosted project, they must provide the project reference and authorize that action. The command format is:

```powershell
npx --yes supabase@latest login
npx --yes supabase@latest link --project-ref <PROJECT_REF>
```

This links the local repository's Supabase CLI configuration to a hosted project. It does not mean the local database is the hosted database.

For ordinary teammate setup, do not run any of these unless the project lead explicitly authorizes the exact operation:

```powershell
npx --yes supabase@latest db push
npx --yes supabase@latest functions deploy
npx --yes supabase@latest secrets set
```

Never use `--debug` when it could print sensitive request details, and never paste access tokens or secrets into chat.

---

## 11. Common problems and fixes

### A. `docker info` cannot connect to the daemon
- Open Docker Desktop.
- Wait until the engine is running.
- Retry `docker info`.
- If Docker reports WSL/virtualization errors, capture the error and ask for help. Do not reset Docker data.

### B. `npx supabase` or `supabase` is not recognized
Use the project-approved invocation:

```powershell
npx --yes supabase@latest --version
```

A globally installed `supabase` command is not required for this workflow.

### C. Supabase start fails while downloading images
- Confirm internet access.
- Confirm Docker Desktop is running.
- Retry once after Docker is healthy.
- Save the full error output. Do not delete Docker volumes or run `docker system prune`.

### D. Port already in use
Run:

```powershell
npx --yes supabase@latest status
Get-NetTCPConnection -State Listen | Where-Object {
    $_.LocalPort -in 54321,54322,54323
} | Format-Table LocalAddress,LocalPort,OwningProcess
```

Do not kill processes blindly. Share the output with the project lead.

### E. Frontend says it cannot reach the server
Check in this order:
1. Docker Desktop engine is running.
2. `npx --yes supabase@latest status` shows the local stack running.
3. The local API port shown by status is reachable.
4. `.env` uses that local API URL and the local anon key.
5. Vite was restarted after `.env` changes.
6. Required Edge Functions are being served by the expected local runtime.

Do not immediately change CORS, JWT verification, or function code to solve a connection problem.

### F. Edge Function returns 404 or cannot be reached
- Confirm the function name and route from the repository.
- Confirm whether the project expects the Docker Edge Runtime or a separate `functions serve` process.
- Check the terminal where the function runtime was started.
- Do not disable JWT verification as a workaround.

### G. Local database looks empty or tables are missing
- Check whether migrations have been applied.
- Ask the project lead before running `db reset`, because it destroys local database data.
- Do not run hosted `db push` as a fix.

---

## 12. Safe shutdown

Stop the Vite dev server with `Ctrl+C` in its terminal.

Stop the local Supabase stack only when finished:

```powershell
npx --yes supabase@latest stop
```

This stops the local Supabase containers. It does not deploy or stop the hosted project. Do not use Docker Desktop's reset/clean options as a routine shutdown step.

---

## 13. Teammate setup completion checklist

- [ ] Git installed and repository cloned from the approved branch.
- [ ] Node.js 22 LTS installed.
- [ ] Docker Desktop installed and engine running.
- [ ] `npm ci` completed successfully.
- [ ] Supabase CLI runs through `npx --yes supabase@latest`.
- [ ] Local Supabase stack starts and `supabase status` succeeds.
- [ ] Local migrations initialized using the approved procedure.
- [ ] Frontend `.env` points to local Supabase and contains only public frontend values.
- [ ] Backend local secrets configured using the approved secure method.
- [ ] Email dry-run behavior verified before any notification test.
- [ ] Vite starts and the app opens in a browser.
- [ ] Teammate can explain that local Docker Supabase and hosted Supabase are separate.
- [ ] No hosted migration, deployment, or secrets change was performed.

---

## 14. What to send when asking for setup help

Send the project lead:
- Windows version.
- Output of `node --version`, `npm --version`, `docker --version`.
- Whether Docker Desktop says the engine is running.
- Output of `npx --yes supabase@latest --version`.
- Output of `npx --yes supabase@latest status` with secret values redacted.
- The complete error message and the command that produced it.

**Never send:** `.env` contents, service-role keys, access tokens, database passwords, `SERVICE_TOKEN`, `WEBHOOK_SECRET`, or `RESEND_API_KEY`.

---

## Project-specific items the project lead must confirm before distributing

This guide intentionally does not invent these details:

1. The canonical repository URL and whether `feature/final-submission` is still the teammate checkout branch.
2. Whether teammates should use a shared hosted Supabase login/link or local-only development.
3. The approved secure process for issuing local backend secrets to teammates.
4. Whether the current project uses `supabase functions serve --env-file` or Docker's Edge Runtime for normal local function execution.
5. The exact migration/seed initialization command for the current branch.
6. Whether a dedicated local email provider/Inbucket workflow is configured and how to verify dry-run.
7. Any required local test accounts and safe demo data.

Do not distribute credentials in this document. Confirm these items with the project lead and update the guide before the whole team follows it.

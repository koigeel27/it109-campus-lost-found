// Fails (exit 1) if a private key is found in the repo, if .env is tracked or not ignored,
// or if the browser source or built bundle mentions a server-only secret.
// Usage: npm run scan:secrets
import { execSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = process.cwd()
const SKIP = new Set(['node_modules', '.git', '.temp', 'coverage', '.vite'])
const problems = []

const PATTERNS = [
  ['Supabase secret key', /sb_secret_[A-Za-z0-9_-]{20,}/],
  ['Resend API key', /\bre_[A-Za-z0-9]{20,}\b/],
  ['Private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['Secret assigned a value', /\b(SUPABASE_SERVICE_ROLE_KEY|SERVICE_TOKEN|WEBHOOK_SECRET|RESEND_API_KEY)\s*[=:]\s*['"]?[A-Za-z0-9._-]{16,}/],
]

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue
    const path = join(dir, name)
    const stat = statSync(path)
    if (stat.isDirectory()) walk(path, out)
    else if (stat.size < 2_000_000 && !/\.(png|jpg|jpeg|webp|zip|ico|woff2?)$/i.test(name)) out.push(path)
  }
  return out
}

// A JWT whose payload says role=service_role is a secret even without a name.
function serviceRoleJwt(text) {
  for (const m of text.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.([A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)) {
    try {
      if (JSON.parse(Buffer.from(m[1], 'base64url').toString()).role === 'service_role') return true
    } catch { /* not a JWT */ }
  }
  return false
}

for (const file of walk(root)) {
  const rel = relative(root, file).replace(/\\/g, '/')
  // This local-only runtime config is private and git-ignored.
  if (rel === 'scripts/scan-secrets.mjs' || rel === 'supabase/.env.local') continue
  const text = readFileSync(file, 'utf8')
  for (const [label, re] of PATTERNS) if (re.test(text)) problems.push(`${rel}: ${label}`)
  if (serviceRoleJwt(text)) problems.push(`${rel}: service_role JWT`)
  // Browser code and the built bundle must never mention server-only names.
  if ((rel.startsWith('src') || rel.startsWith('dist')) && /service_role|SERVICE_ROLE_KEY|RESEND_API_KEY|WEBHOOK_SECRET|SERVICE_TOKEN/.test(text)) {
    problems.push(`${rel}: server-only secret name in browser code`)
  }
}

const ignore = existsSync('.gitignore') ? readFileSync('.gitignore', 'utf8') : ''
if (!/^\.env\s*$/m.test(ignore)) problems.push('.gitignore does not ignore .env')
if (existsSync('.git')) {
  try {
    const tracked = execSync('git ls-files', { encoding: 'utf8' }).split('\n')
    if (tracked.some((f) => /(^|\/)\.env($|\.)/.test(f) && !f.endsWith('.env.example'))) problems.push('A .env file is tracked by Git')
  } catch { /* git not available */ }
}

if (problems.length) {
  console.error('SECRET SCAN FAILED:\n - ' + problems.join('\n - '))
  process.exit(1)
}
console.log('Secret scan passed: no private keys, .env ignored, browser code clean.')
console.log('Reminder: this checks files only. Check history with: git log --all -p -S"service_role" --oneline')

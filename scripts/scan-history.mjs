// Scans every commit on every branch for secrets. Exit 1 if any is found.
// Usage: npm run scan:history   (run before submitting; a hit means ROTATE the key)
import { execFileSync } from 'node:child_process'

const PATTERNS = [
  ['Supabase secret key', /sb_secret_[A-Za-z0-9_-]{20,}/],
  ['Resend API key', /\bre_[A-Za-z0-9]{20,}\b/],
  ['Private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['Secret assigned a value', /\b(SUPABASE_SERVICE_ROLE_KEY|SERVICE_TOKEN|WEBHOOK_SECRET|RESEND_API_KEY)\s*[=:]\s*['"]?[A-Za-z0-9._-]{16,}/],
]

function serviceRoleJwt(text) {
  for (const m of text.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.([A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)) {
    try {
      if (JSON.parse(Buffer.from(m[1], 'base64url').toString()).role === 'service_role') return true
    } catch { /* not a JWT */ }
  }
  return false
}

let log
try {
  log = execFileSync('git', ['log', '--all', '-p', '--no-color', '--format=commit %H %an %s'], {
    encoding: 'utf8', maxBuffer: 512 * 1024 * 1024,
  })
} catch {
  console.error('Not a Git repository (or git is missing). Run this inside your clone.')
  process.exit(2)
}

const hits = new Map()
let commit = 'unknown'
let file = ''
for (const line of log.split('\n')) {
  if (line.startsWith('commit ')) { commit = line.slice(7, 19); continue }
  if (line.startsWith('+++ b/')) { file = line.slice(6); continue }
  if (!line.startsWith('+') || line.startsWith('+++')) continue
  // Added lines only. Placeholders in .env.example and docs are fine.
  if (/\.env\.example$/.test(file)) continue
  for (const [label, re] of PATTERNS) {
    if (re.test(line)) hits.set(`${commit} ${file} ${label}`, true)
  }
  if (serviceRoleJwt(line)) hits.set(`${commit} ${file} service_role JWT`, true)
}

if (hits.size) {
  console.error('SECRETS FOUND IN GIT HISTORY (rotate each key; deleting the file is not enough):')
  for (const h of hits.keys()) console.error(`  ${h}`)
  process.exit(1)
}
console.log('History scan passed: no secrets found in any commit on any branch.')

// Fails (exit 1) if a service's SQL touches a schema owned by another service.
// Accounts owns `accounts.*`, Items owns `items.*`, Claims owns `claims.*`.
// Usage: npm run check:boundaries
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = join(process.cwd(), 'supabase', 'functions')
const OWNS = {
  'accounts-service': 'accounts',
  'items-service': 'items',
  'claims-service': 'claims',
  'webhook-claim-created': 'claims', // records its deliveries in claims.webhook_deliveries
}
const NONE = ['rpc-daily-summary', 'systems-health'] // call functions/HTTP only, no table access
const SCHEMAS = ['accounts', 'items', 'claims']
const problems = []

function files(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : []
  })
}

// Only SQL strings count: "from items.items", "update claims.claims", "join accounts.profiles", ...
const SQL = /\b(from|join|update|into|delete\s+from)\s+(accounts|items|claims)\.[a-z_]+/gi

for (const [svc, schema] of Object.entries(OWNS)) {
  for (const f of files(join(root, svc))) {
    const text = readFileSync(f, 'utf8')
    for (const m of text.matchAll(SQL)) {
      if (m[2].toLowerCase() !== schema) problems.push(`${relative(process.cwd(), f)}: ${svc} reads ${m[2]}.* (owner is another service)`)
    }
  }
}
for (const svc of NONE) {
  for (const f of files(join(root, svc))) {
    for (const m of readFileSync(f, 'utf8').matchAll(SQL)) problems.push(`${relative(process.cwd(), f)}: ${svc} must not read ${m[2]}.* tables`)
  }
}
// Shared code may name schemas only in the audit helper's fixed list.
for (const f of files(join(root, '_shared'))) {
  for (const m of readFileSync(f, 'utf8').matchAll(SQL)) problems.push(`${relative(process.cwd(), f)}: shared code reads ${m[2]}.* directly`)
}

if (problems.length) {
  console.error('Boundary check FAILED:\n' + problems.map((p) => '  ' + p).join('\n'))
  process.exit(1)
}
console.log(`Boundary check passed: ${Object.keys(OWNS).length} services read only the schema they own; ${NONE.length} coordinator/RPC functions read no tables.`)

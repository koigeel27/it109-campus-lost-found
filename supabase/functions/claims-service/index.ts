import { AuditService } from '../_shared/audit.ts'
import { AuthService } from '../_shared/auth.ts'
import { functionsBase } from '../_shared/config.ts'
import { getDatabase } from '../_shared/db.ts'
import { json, readJson, readPage, Router } from '../_shared/http.ts'
import { RateLimiter } from '../_shared/rateLimit.ts'
import { ServiceClient } from '../_shared/serviceClient.ts'
import { requireUuid } from '../_shared/validation.ts'
import { WebhookNotifier } from './notifier.ts'
import { ClaimRepository } from './repository.ts'
import { ClaimService } from './service.ts'

const auth = new AuthService()
const audit = new AuditService('claims')
const services = new ServiceClient()
const notifier = new WebhookNotifier()
const creates = new RateLimiter(10, 60_000)
const writes = new RateLimiter(60, 60_000)
const tests = new RateLimiter(5, 60_000)
const internalWrites = new RateLimiter(60, 60_000)

let service: ClaimService | undefined
async function claims() {
  service ??= new ClaimService({ db: await getDatabase(), repo: (q) => new ClaimRepository(q), audit, services, notifier })
  return service
}

const router = new Router('claims-service')

async function dependency(name: string): Promise<'OK' | 'DOWN'> {
  try {
    const res = await fetch(`${functionsBase()}/${name}/health`, { signal: AbortSignal.timeout(5000) })
    const body = await res.json()
    return res.ok && body.status === 'OK' ? 'OK' : 'DOWN'
  } catch {
    return 'DOWN'
  }
}

// Claims depends on Items and Accounts. If either is down, Claims still answers
// but reports DEGRADED, and names the failed dependency.
router.get('/health', async () => {
  const start = Date.now()
  let databaseState: 'OK' | 'DOWN' = 'DOWN'
  try {
    const db = await getDatabase()
    await db.query('select 1')
    const claim = await db.query<{ claim_table: unknown }>("select to_regclass('claims.claims') as claim_table")
    const auditTable = await db.query<{ audit_table: unknown }>("select to_regclass('claims.audit_log') as audit_table")
    const delivery = await db.query<{ delivery_table: unknown }>("select to_regclass('claims.webhook_deliveries') as delivery_table")
    if (!claim[0]?.claim_table || !auditTable[0]?.audit_table || !delivery[0]?.delivery_table) throw new Error('required claims schema objects are missing')
    databaseState = 'OK'
  } catch {
    databaseState = 'DOWN'
  }
  const [items, accounts] = await Promise.all([
    dependency('items-service'),
    dependency('accounts-service'),
  ])
  const ok = items === 'OK' && accounts === 'OK' && databaseState === 'OK'
  return json({ service: 'claims', status: ok ? 'OK' : 'DEGRADED', database: databaseState, depends_on: { items, accounts }, ms: Date.now() - start })
})

router.post('/claims', async ({ req }) => {
  const user = await auth.authenticate(req)
  creates.check(`create:${user.id}`)
  return json(await (await claims()).create(user, await readJson(req)), 201)
})

router.get('/claims', async ({ req, query }) => {
  const user = await auth.authenticate(req)
  const { limit, offset } = readPage(query)
  return json(await (await claims()).list(user, query, limit, offset))
})

// Sends a signed test event to the webhook so the integration page can show it live.
router.post('/claims/webhook-test', async ({ req }) => {
  const user = await auth.authenticate(req)
  tests.check(`webhook-test:${user.id}`)
  const result = await notifier.notify({
    event: 'integration.test',
    claim_id: crypto.randomUUID(),
    item_id: crypto.randomUUID(),
    item_title: 'Integration test item',
    owner_id: user.id,
  })
  return json({ webhook: result })
})

router.post('/internal/items/:id/closed', async ({ req, params }) => {
  auth.requireService(req)
  internalWrites.check('internal-item-close')
  const count = await (await claims()).closeItem(requireUuid(params.id))
  return json({ rejected: count })
})

router.get('/claims/:id', async ({ req, params }) => {
  const user = await auth.authenticate(req)
  return json(await (await claims()).get(user, requireUuid(params.id)))
})

router.patch('/claims/:id', async ({ req, params }) => {
  const user = await auth.authenticate(req)
  writes.check(`write:${user.id}`)
  return json(await (await claims()).updateMessage(user, requireUuid(params.id), await readJson(req)))
})

router.patch('/claims/:id/decision', async ({ req, params }) => {
  const user = await auth.authenticate(req)
  auth.requireAdmin(user)
  writes.check(`write:${user.id}`)
  return json(await (await claims()).decide(user, requireUuid(params.id), await readJson(req)))
})

router.delete('/claims/:id', async ({ req, params }) => {
  const user = await auth.authenticate(req)
  writes.check(`write:${user.id}`)
  await (await claims()).remove(user, requireUuid(params.id))
  return json(null, 204)
})

router.get('/audit', async ({ req, query }) => {
  const user = await auth.authenticate(req)
  auth.requireAdmin(user)

  const { limit, offset } = readPage(query)
  const db = await getDatabase()

  const entries = await db.transaction(
    (tx) => audit.list(tx, limit, offset),
    {
      actorType: 'user',
      userId: user.id,
      userRole: user.role,
      serviceName: 'claims',
    },
  )

  return json({ entries })
})

Deno.serve((req) => router.handle(req))

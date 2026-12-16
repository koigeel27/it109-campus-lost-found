import { AuditService } from '../_shared/audit.ts'
import { AuthService } from '../_shared/auth.ts'
import { getDatabase } from '../_shared/db.ts'
import { json, readJson, readPage, Router } from '../_shared/http.ts'
import { RateLimiter } from '../_shared/rateLimit.ts'
import { StorageClient } from '../_shared/storage.ts'
import { requireUuid, Validator } from '../_shared/validation.ts'
import { ServiceClient } from '../_shared/serviceClient.ts'
import { BUCKET } from './photo.ts'
import { ItemRepository } from './repository.ts'
import { ItemService } from './service.ts'

const auth = new AuthService()
const audit = new AuditService('items')
const services = new ServiceClient()
const writes = new RateLimiter(60, 60_000)
const uploads = new RateLimiter(10, 60_000)

let service: ItemService | undefined
async function items() {
  service ??= new ItemService({
    db: await getDatabase(),
    repo: (q) => new ItemRepository(q),
    audit,
    storage: new StorageClient(BUCKET),
    services,
  })
  return service
}

const router = new Router('items-service')

router.get('/health', async () => {
  const start = Date.now()
  try {
    const db = await getDatabase()
    await db.query('select 1')
    const item = await db.query<{ item_table: unknown }>("select to_regclass('items.items') as item_table")
    const auditTable = await db.query<{ audit_table: unknown }>("select to_regclass('items.audit_log') as audit_table")
    if (!item[0]?.item_table || !auditTable[0]?.audit_table) throw new Error('required items schema objects are missing')
    return json({ service: 'items', status: 'OK', database: 'OK', ms: Date.now() - start })
  } catch (err) {
    console.error('items health: database check failed', err)
    return json({ service: 'items', status: 'DEGRADED', database: 'DOWN', ms: Date.now() - start }, 503)
  }
})

router.get('/items', async ({ req, query }) => {
  const user = await auth.authenticate(req)
  const { limit, offset } = readPage(query)
  return json(await (await items()).list(user, query, limit, offset))
})

router.post('/items', async ({ req }) => {
  const user = await auth.authenticate(req)
  writes.check(`create:${user.id}`)
  return json(await (await items()).create(user, await readJson(req)), 201)
})

router.get('/items/:id', async ({ req, params }) => {
  const user = await auth.authenticate(req)
  return json(await (await items()).get(user, requireUuid(params.id)))
})

router.patch('/items/:id', async ({ req, params }) => {
  const user = await auth.authenticate(req)
  writes.check(`write:${user.id}`)
  return json(await (await items()).update(user, requireUuid(params.id), await readJson(req)))
})

router.delete('/items/:id', async ({ req, params }) => {
  const user = await auth.authenticate(req)
  writes.check(`write:${user.id}`)
  await (await items()).remove(user, requireUuid(params.id))
  return json(null, 204)
})

router.patch('/items/:id/status', async ({ req, params }) => {
  const user = await auth.authenticate(req)
  auth.requireAdmin(user)
  writes.check(`status:${user.id}`)
  return json(await (await items()).changeStatus(user, requireUuid(params.id), await readJson(req)))
})

router.put('/items/:id/photo', async ({ req, params }) => {
  const user = await auth.authenticate(req)
  uploads.check(`upload:${user.id}`)
  return json(await (await items()).setPhoto(user, requireUuid(params.id), req))
})

router.delete('/items/:id/photo', async ({ req, params }) => {
  const user = await auth.authenticate(req)
  writes.check(`write:${user.id}`)
  return json(await (await items()).deletePhoto(user, requireUuid(params.id)))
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
      serviceName: 'items',
    },
  )

  return json({ entries })
})

// ---- internal routes: service token only, used by claims-service ----
router.get('/internal/items/:id', async ({ req, params }) => {
  auth.requireService(req)
  return json(await (await items()).internalGet(requireUuid(params.id)))
})

router.patch('/internal/items/:id/status', async ({ req, params }) => {
  auth.requireService(req)
  writes.check('internal-status')
  const body = await readJson(req)
  const v = new Validator()
  const actorId = v.uuid(body.actor_id, 'actor_id')
  const claimId = v.uuid(body.claim_id, 'claim_id')
  v.done()
  const actor = { id: actorId!, email: '', fullName: '', role: 'admin' as const }
  return json(await (await items()).changeStatus(actor, requireUuid(params.id), body, { internal: true, claimId }))
})

Deno.serve((req) => router.handle(req))

import { AuditService } from '../_shared/audit.ts'
import { AuthService } from '../_shared/auth.ts'
import { env } from '../_shared/config.ts'
import { getDatabase } from '../_shared/db.ts'
import { EmailClient } from '../_shared/email.ts'
import { json, readJson, readPage, Router } from '../_shared/http.ts'
import { RateLimiter } from '../_shared/rateLimit.ts'
import { requireUuid } from '../_shared/validation.ts'
import { AuthAdmin, ProfileRepository } from './repository.ts'
import { AccountService } from './service.ts'

const auth = new AuthService()
const audit = new AuditService('accounts')
const email = new EmailClient()
const writes = new RateLimiter(30, 60_000)
const testEmails = new RateLimiter(3, 60_000)

let service: AccountService | undefined
async function accounts() {
  if (!service) {
    const db = await getDatabase()
    service = new AccountService({
      db,
      repo: new ProfileRepository(db),
      repoFor: (q) => new ProfileRepository(q),
      authAdmin: new AuthAdmin(() => env('SUPABASE_URL'), () => env('SUPABASE_SERVICE_ROLE_KEY')),
      audit,
    })
  }
  return service
}

const router = new Router('accounts-service')

router.get('/health', async () => {
  const start = Date.now()
  try {
    const db = await getDatabase()
    await db.query('select 1')
    const profile = await db.query<{ profile_table: unknown }>("select to_regclass('accounts.profiles') as profile_table")
    const auditTable = await db.query<{ audit_table: unknown }>("select to_regclass('accounts.audit_log') as audit_table")
    if (!profile[0]?.profile_table || !auditTable[0]?.audit_table) throw new Error('required accounts schema objects are missing')
    return json({ service: 'accounts', status: 'OK', database: 'OK', ms: Date.now() - start })
  } catch (err) {
    console.error('accounts health: database check failed', err)
    return json({ service: 'accounts', status: 'DEGRADED', database: 'DOWN', ms: Date.now() - start }, 503)
  }
})

router.get('/me', async ({ req }) => {
  const user = await auth.authenticate(req) // check the token before touching the database
  return json(await (await accounts()).me(user))
})

router.patch('/me', async ({ req }) => {
  const user = await auth.authenticate(req)
  writes.check(`me:${user.id}`)
  return json(await (await accounts()).updateMe(user, await readJson(req)))
})

router.delete('/me', async ({ req }) => {
  const user = await auth.authenticate(req)
  writes.check(`me:${user.id}`)
  await (await accounts()).deleteMe(user)
  return json(null, 204)
})

// Third-party integration check: sends one real email to the signed-in user.
router.post('/me/test-email', async ({ req }) => {
  const user = await auth.authenticate(req)
  testEmails.check(`test-email:${user.id}`)
  if (!user.email) return json({ error: { code: 'no_email', message: 'Your account has no email address.' } }, 422)
  const result = await email.send({
    to: user.email,
    subject: 'Campus Lost & Found: test email',
    text: 'This is a test message from the Campus Lost & Found integration page. If you can read it, the email integration works.',
  })
  if (result.status === 'dry_run') {
    return json({ sent: false, dry_run: true, provider_id: result.id })
  }
  return json({ sent: true, provider: 'resend', provider_id: result.id })
})

router.get('/profiles', async ({ req, query }) => {
  auth.requireAdmin(await auth.authenticate(req))
  const { limit, offset } = readPage(query)
  return json(await (await accounts()).listProfiles(query, limit, offset))
})

router.patch('/profiles/:id/role', async ({ req, params }) => {
  const admin = await auth.authenticate(req)
  auth.requireAdmin(admin)
  writes.check(`admin:${admin.id}`)
  return json(await (await accounts()).changeRole(admin, requireUuid(params.id), await readJson(req)))
})

router.delete('/profiles/:id', async ({ req, params }) => {
  const admin = await auth.authenticate(req)
  auth.requireAdmin(admin)
  writes.check(`admin:${admin.id}`)
  await (await accounts()).deleteProfile(admin, requireUuid(params.id))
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
      serviceName: 'accounts',
    },
  )

  return json({ entries })
})

// Internal: service token only. Used by claims-service and the email webhook.
router.get('/internal/users/:id', async ({ req, params }) => {
  auth.requireService(req)
  return json(await (await accounts()).contact(requireUuid(params.id)))
})

Deno.serve((req) => router.handle(req))

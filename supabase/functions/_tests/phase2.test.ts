import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AuthService } from '../_shared/auth.ts'
import { AppError } from '../_shared/errors.ts'
import { ServiceClient } from '../_shared/serviceClient.ts'
import { Router, json } from '../_shared/http.ts'
import { WebhookNotifier } from '../claims-service/notifier.ts'
import { AccountService } from '../accounts-service/service.ts'
import { cleanMeta } from '../_shared/audit.ts'
import { auditSpy, fakeDb, ID_A, ID_ADMIN, member } from './helpers.ts'

const statusIs = (n: number) => (error: unknown) =>
  error instanceof AppError && error.status === n

test('accounts: changeRole refuses self and writes an audit row', async () => {
  await assert.rejects(
    new AccountService({
      db: fakeDb,
      repo: {} as never,
      repoFor: () => ({
        find: async () => before,
        setRole: async (_id: string, role: string) => {
          roleChanged = role
          return { id: ID_A, role }
        },
      }) as never,
      authAdmin: { setRole: async () => {}, deleteUser: async () => {} },
      audit: auditSpy() as never,
    }).changeRole(member(ID_ADMIN, 'admin'), ID_ADMIN, { role: 'member' }),
    statusIs(409),
  )

  const audit = auditSpy()
  let roleChanged = ''
  const before = { id: ID_A, role: 'member' }
  const repo = {
    find: async () => before,
  }
  const service = new AccountService({
    db: fakeDb,
    repo: repo as never,
    repoFor: () => ({ setRole: async (_id: string, role: string) => {
      roleChanged = role
      return { id: ID_A, role }
    } }) as never,
    authAdmin: { setRole: async (_id: string, role: string) => { roleChanged = role }, deleteUser: async () => {} },
    audit: audit as never,
  })
  await service.changeRole(member(ID_ADMIN, 'admin'), ID_A, { role: 'admin' })
  assert.equal(roleChanged, 'admin')
  assert.equal(audit.calls[0].action, 'account.role_change')
  assert.deepEqual(audit.calls[0].meta, { from: 'member', to: 'admin' })
  assert.deepEqual(cleanMeta(audit.calls[0].meta), { from: 'member', to: 'admin' })
})

test('accounts: updateMe rejects empty and non-boolean preference bodies', async () => {
  const service = new AccountService({
    db: fakeDb,
    repo: {} as never,
    repoFor: () => ({
      find: async () => ({ id: ID_A, role: 'member' }),
    }) as never,
    authAdmin: { setRole: async () => {}, deleteUser: async () => {} },
    audit: auditSpy() as never,
  })
  await assert.rejects(service.updateMe(member(ID_A), {}), statusIs(422))
  await assert.rejects(
    service.updateMe(member(ID_A), { notify_claim_email: 'yes' }),
    statusIs(422),
  )
})

test('accounts: deleteProfile refuses self', async () => {
  const service = new AccountService({
    db: fakeDb,
    repo: {} as never,
    repoFor: () => ({} as never),
    authAdmin: { setRole: async () => {}, deleteUser: async () => {} },
    audit: auditSpy() as never,
  })
  await assert.rejects(
    service.deleteProfile(member(ID_ADMIN, 'admin'), ID_ADMIN),
    statusIs(409),
  )
})

test('accounts: self and admin deletion are audited without personal data', async () => {
  const audit = auditSpy()
  const deleted: string[] = []
  const service = new AccountService({
    db: fakeDb,
    repo: { find: async () => ({ id: ID_A, role: 'member' }) } as never,
    repoFor: () => ({} as never),
    authAdmin: {
      setRole: async () => {},
      deleteUser: async (id: string) => { deleted.push(id) },
    },
    audit: audit as never,
  })
  await service.deleteMe(member(ID_A))
  await service.deleteProfile(member(ID_ADMIN, 'admin'), ID_A)
  assert.deepEqual(deleted, [ID_A, ID_A])
  assert.deepEqual(audit.calls.map((entry) => entry.action), ['account.delete', 'account.delete'])
  assert.deepEqual(cleanMeta(audit.calls[0].meta), { self: true })
  assert.deepEqual(cleanMeta(audit.calls[1].meta), { role: 'member' })
})

test('an unexpected accounts service error is returned as a generic response', async () => {
  const service = new AccountService({
    db: fakeDb,
    repo: { ensure: async () => { throw new Error('select private.accounts') } } as never,
    repoFor: () => ({} as never),
    authAdmin: { setRole: async () => {}, deleteUser: async () => {} },
    audit: auditSpy() as never,
  })
  const router = new (await import('../_shared/http.ts')).Router('accounts-test')
  router.get('/me', async () => (await import('../_shared/http.ts')).json(await service.me(member(ID_A))))
  const original = console.error
  console.error = () => {}
  try {
    const response = await router.handle(new Request('https://x.test/accounts-test/me'))
    const text = await response.text()
    assert.equal(response.status, 500)
    assert.ok(!text.includes('private.accounts'))
    assert.ok(!text.includes('Error:'))
  } finally {
    console.error = original
  }
})

test('AuthService: missing header, upstream 401, and unreachable auth return required statuses', async () => {
  const settings = { baseUrl: () => 'https://auth.test', anonKey: () => 'anon-test' }

  await assert.rejects(
    new AuthService().authenticate(new Request('https://x.test')),
    statusIs(401),
  )
  await assert.rejects(
    new AuthService(async () => new Response('{}', { status: 401 }), settings).authenticate(
      new Request('https://x.test', { headers: { Authorization: 'Bearer bad' } }),
    ),
    statusIs(401),
  )
  await assert.rejects(
    new AuthService(async () => { throw new Error('network down') }, settings).authenticate(
      new Request('https://x.test', { headers: { Authorization: 'Bearer token' } }),
    ),
    statusIs(502),
  )
})

test('AuthService: only app_metadata role can make an admin', async () => {
  const settings = { baseUrl: () => 'https://auth.test', anonKey: () => 'anon-test' }
  const fetcher = async () => new Response(JSON.stringify({
    id: ID_A,
    email: 'a@example.test',
    user_metadata: { full_name: 'A', role: 'admin' },
    app_metadata: { role: 'member' },
  }), { status: 200 })
  const auth = await new AuthService(fetcher, settings).authenticate(
    new Request('https://x.test', { headers: { Authorization: 'Bearer token' } }),
  )
  assert.equal(auth.role, 'member')
})

test('ServiceClient: 404 passes through, 5xx maps to 502, timeout maps to 502', async () => {
  const settings = { baseUrl: () => 'https://project.test/functions/v1', serviceToken: () => 'service-test' }

  await assert.rejects(
    new ServiceClient(async () => new Response(JSON.stringify({ error: { code: 'not_found', message: 'Missing.' } }), { status: 404 }), settings).call('items-service', '/missing'),
    statusIs(404),
  )
  await assert.rejects(
    new ServiceClient(async () => new Response('down', { status: 503 }), settings).call('items-service', '/health'),
    statusIs(502),
  )
  await assert.rejects(
    new ServiceClient(async (_url, init) => {
      init?.signal?.throwIfAborted()
      throw new DOMException('Aborted', 'AbortError')
    }, settings).call('items-service', '/timeout'),
    statusIs(502),
  )
})

test('WebhookNotifier: sent, skipped, and failed deliveries map correctly', async () => {
  const settings = { baseUrl: () => 'https://project.test/functions/v1', webhookSecret: () => 'secret-test' }
  const event = { event: 'claim.created' as const, claim_id: 'c1', item_id: 'i1', item_title: 'Bottle', owner_id: ID_A }

  assert.deepEqual(
    await new WebhookNotifier(async () => new Response(JSON.stringify({ delivered: true }), { status: 200 }), settings).notify(event),
    { status: 'sent' },
  )
  assert.deepEqual(
    await new WebhookNotifier(async () => new Response(JSON.stringify({ delivered: false, skipped: true, reason: 'preference' }), { status: 200 }), settings).notify(event),
    { status: 'skipped', reason: 'preference' },
  )
  assert.deepEqual(
    await new WebhookNotifier(async () => new Response(JSON.stringify({ delivered: false, dry_run: true }), { status: 200 }), settings).notify(event),
    { status: 'dry_run' },
  )
  assert.deepEqual(
    await new WebhookNotifier(async () => new Response(JSON.stringify({ delivered: false, failed: true, reason: 'provider_error' }), { status: 200 }), settings).notify(event),
    { status: 'failed', reason: 'provider_error' },
  )
  assert.equal(
    (await new WebhookNotifier(async () => new Response(JSON.stringify({ error: { code: 'provider_failed' } }), { status: 502 }), settings).notify(event)).status,
    'failed',
  )
  assert.equal(
    (await new WebhookNotifier(async () => { throw new Error('unreachable') }, settings).notify(event)).status,
    'failed',
  )
})

test('Router handles function and service pathname forms', async () => {
  const router = new Router('demo-service')
  router.get('/things/:id', ({ params }) => json({ id: params.id }))
  for (const pathname of [
    '/functions/v1/demo-service/things/abc',
    '/demo-service/things/abc',
  ]) {
    const response = await router.handle(new Request(`https://x.test${pathname}`))
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { id: 'abc' })
  }
})

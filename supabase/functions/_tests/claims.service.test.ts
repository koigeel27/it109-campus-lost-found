import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ClaimService } from '../claims-service/service.ts'
import type { ClaimStore } from '../claims-service/repository.ts'
import { auditSpy, fakeDb, ID_A, ID_ADMIN, ID_B, ITEM_ID, member } from './helpers.ts'

function setup(item: Record<string, any> = {}, claimInit: Record<string, any> = {}, overrides: Record<string, any> = {}) {
  const claims: Record<string, any> = { c1: { id: 'c1', item_id: ITEM_ID, claimant_id: ID_B, item_owner_id: ID_A, status: 'pending', message: 'mine', ...claimInit } }
  const store: ClaimStore = {
    insert: async (c) => (claims.new = { id: 'new', status: 'pending', ...c }),
    find: async (id) => overrides.repoFind ? overrides.repoFind(id) : claims[id] ?? null,
    findForUpdate: async (id) => claims[id] ?? null,
    list: async () => ({ rows: Object.values(claims), total: 1 }),
    updateMessage: async (id, m) => Object.assign(claims[id], { message: m }),
    decide: async (id, s) => Object.assign(claims[id], { status: s }),
    remove: async (id) => delete claims[id],
    rejectPendingForItem: async (itemId) => Object.values(claims)
      .filter((claim) => claim.item_id === itemId && claim.status === 'pending')
      .map((claim) => Object.assign(claim, { status: 'rejected' })),
  }
  const calls: any[] = []
  const audit = auditSpy()
  const notified: any[] = []
  const service = new ClaimService({
    db: overrides.db ?? fakeDb, repo: () => store, audit: audit as any,
    services: { call: async (...args: any[]) => {
      calls.push(args)
      return overrides.serviceCall
        ? overrides.serviceCall(...args)
        : { id: ITEM_ID, owner_id: ID_A, title: 'Bottle', status: 'verified', ...item }
    } } as any,
    notifier: { notify: async (e) => { notified.push(e); return { status: 'sent' } } },
  })
  return { service, claims, calls, audit, notified }
}
const status = (e: any, n: number) => e.status === n
const MSG = { item_id: ITEM_ID, message: 'It has my sticker.' }

test('a member can claim a verified item and the webhook is notified', async () => {
  const { service, notified, calls } = setup()
  const claim: any = await service.create(member(ID_B), MSG)
  assert.equal(claim.status, 'pending')
  assert.equal(claim.notification.status, 'sent')
  assert.equal(notified[0].owner_id, ID_A)
  assert.equal(calls[0][0], 'items-service') // item checked over HTTP, not by reading its table
})
test('you cannot claim your own item, or an item that is not verified', async () => {
  await assert.rejects(setup().service.create(member(ID_A), MSG), (e) => status(e, 409))
  await assert.rejects(setup({ status: 'pending' }).service.create(member(ID_B), MSG), (e) => status(e, 409))
})
test('claim input is validated', async () => {
  const { service } = setup()
  await assert.rejects(service.create(member(ID_B), { item_id: "1' OR '1'='1", message: 'x' }), (e) => status(e, 422))
  await assert.rejects(service.create(member(ID_B), { item_id: ITEM_ID, message: '' }), (e) => status(e, 422))
})
test("a stranger cannot read someone else's claim (404)", async () => {
  const { service } = setup()
  await assert.rejects(service.get(member('33333333-3333-4333-8333-333333333333'), 'c1'), (e) => status(e, 404))
  assert.equal((await service.get(member(ID_B), 'c1')).id, 'c1')
  assert.equal((await service.get(member(ID_A), 'c1')).id, 'c1') // the item owner
})
test('only admins can list every claim', async () => {
  const { service } = setup()
  await assert.rejects(service.list(member(ID_B), new URLSearchParams('scope=all'), 20, 0), (e) => status(e, 403))
  await service.list(member(ID_ADMIN, 'admin'), new URLSearchParams('scope=all'), 20, 0)
})
test('the claimant edits a pending claim; nobody edits a decided one', async () => {
  const pending = setup()
  assert.equal((await pending.service.updateMessage(member(ID_B), 'c1', { message: 'new' })).message, 'new')
  await assert.rejects(pending.service.updateMessage(member(ID_A), 'c1', { message: 'x' }), (e) => status(e, 403))
  const decided = setup({}, { status: 'approved' })
  await assert.rejects(decided.service.updateMessage(member(ID_B), 'c1', { message: 'x' }), (e) => status(e, 409))
})
test('approving marks the item claimed through items-service and writes an audit row', async () => {
  const { service, calls, audit } = setup()
  const out: any = await service.decide(member(ID_ADMIN, 'admin'), 'c1', { status: 'approved' })
  assert.equal(out.status, 'approved')
  assert.equal(calls[0][1], `/internal/items/${ITEM_ID}/status`)
  assert.equal(calls[0][2].body.claim_id, 'c1')
  assert.equal(audit.calls[0].action, 'claim.approve')
})
test('approval transaction failure compensates the item status', async () => {
  let transactionCount = 0
  const db = {
    ...fakeDb,
    transaction: async <T>(fn: Parameters<typeof fakeDb.transaction<T>>[0]) => {
      transactionCount++
      if (transactionCount === 1) throw new Error('transaction failed')
      return fn({ query: async () => [] })
    },
  }
  const state: string[] = []
  const { service, calls } = setup({}, {}, {
    db,
    serviceCall: async (_service: string, path: string, opts?: any) => {
      if (opts?.method === 'PATCH') state.push(opts.body.status)
      return { id: ITEM_ID, owner_id: ID_A, title: 'Bottle', status: 'verified' }
    },
  })
  const original = console.error
  console.error = () => {}
  try {
    await assert.rejects(service.decide(member(ID_ADMIN, 'admin'), 'c1', { status: 'approved' }))
  } finally {
    console.error = original
  }
  assert.deepEqual(state, ['claimed', 'verified'])
  assert.deepEqual(calls.map((call) => call[1]), [
    `/internal/items/${ITEM_ID}/status`,
    `/internal/items/${ITEM_ID}/status`,
  ])
})
test('approval compensation does not revert an item after a concurrent approval commits', async () => {
  let transactionCount = 0
  const db = {
    ...fakeDb,
    transaction: async <T>(fn: Parameters<typeof fakeDb.transaction<T>>[0]) => {
      transactionCount++
      if (transactionCount === 1) throw new Error('transaction failed')
      const current = setupResult.claims.c1
      current.status = 'approved'
      return fn({ query: async () => [] })
    },
  }
  const setupResult = setup({}, {}, { db })
  const original = console.error
  console.error = () => {}
  try {
    await assert.rejects(setupResult.service.decide(member(ID_ADMIN, 'admin'), 'c1', { status: 'approved' }))
  } finally {
    console.error = original
  }
  assert.equal(setupResult.calls.length, 1)
  assert.equal(setupResult.claims.c1.status, 'approved')
})
test('approval retry succeeds when the same claim already claimed the item', async () => {
  let itemStatus = 'verified'
  let transactionCount = 0
  const db = {
    ...fakeDb,
    transaction: async <T>(fn: Parameters<typeof fakeDb.transaction<T>>[0]) => {
      transactionCount++
      if (transactionCount === 1) throw new Error('temporary transaction failure')
      return fn({ query: async () => [] })
    },
  }
  const { service, claims } = setup({}, {}, {
    db,
    serviceCall: async (_service: string, _path: string, opts?: any) => {
      if (opts?.method === 'PATCH' && opts.body.status === 'claimed') {
        itemStatus = 'claimed'
        return { status: itemStatus }
      }
      if (opts?.method === 'PATCH' && opts.body.status === 'verified') {
        throw new Error('compensation unavailable')
      }
      return { id: ITEM_ID, owner_id: ID_A, title: 'Bottle', status: itemStatus }
    },
  })
  const original = console.error
  console.error = () => {}
  try {
    await assert.rejects(service.decide(member(ID_ADMIN, 'admin'), 'c1', { status: 'approved' }))
    const result = await service.decide(member(ID_ADMIN, 'admin'), 'c1', { status: 'approved' })
    assert.equal(result.status, 'approved')
    assert.equal(claims.c1.status, 'approved')
    assert.equal(itemStatus, 'claimed')
  } finally {
    console.error = original
  }
})
test('rejecting does not touch the item; a decided claim cannot be decided again', async () => {
  const { service, calls } = setup()
  await service.decide(member(ID_ADMIN, 'admin'), 'c1', { status: 'rejected' })
  assert.equal(calls.length, 0)
  await assert.rejects(service.decide(member(ID_ADMIN, 'admin'), 'c1', { status: 'approved' }), (e) => status(e, 409))
})
test('the claimant can cancel a pending claim; strangers cannot; admin delete is audited', async () => {
  const a = setup()
  await assert.rejects(a.service.remove(member(ID_A), 'c1'), (e) => status(e, 403))
  await a.service.remove(member(ID_B), 'c1')
  assert.equal(a.claims.c1, undefined)
  const b = setup()
  await b.service.remove(member(ID_ADMIN, 'admin'), 'c1')
  assert.equal(b.audit.calls[0].action, 'claim.admin_delete')
})
test('closing an item rejects pending claims and writes one automatic audit row per claim', async () => {
  const setupResult = setup()
  setupResult.claims.c2 = {
    id: 'c2',
    item_id: ITEM_ID,
    claimant_id: ID_A,
    item_owner_id: ID_B,
    status: 'pending',
    message: 'another claim',
  }
  setupResult.claims.c3 = {
    id: 'c3',
    item_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    claimant_id: ID_A,
    item_owner_id: ID_B,
    status: 'pending',
    message: 'unrelated claim',
  }
  const rejected = await setupResult.service.closeItem(ITEM_ID)
  assert.equal(rejected, 2)
  assert.equal(setupResult.claims.c1.status, 'rejected')
  assert.equal(setupResult.claims.c2.status, 'rejected')
  assert.equal(setupResult.claims.c3.status, 'pending')
  assert.deepEqual(setupResult.audit.calls.map((entry) => [entry.actorId, entry.action, entry.targetId, entry.meta]), [
    [null, 'claim.auto_reject', 'c1', { item_id: ITEM_ID }],
    [null, 'claim.auto_reject', 'c2', { item_id: ITEM_ID }],
  ])
})
test('an unexpected claims service error is returned as a generic response', async () => {
  const { service } = setup({}, {}, { repoFind: async () => { throw new Error('select private.claims') } })
  const { json, Router } = await import('../_shared/http.ts')
  const router = new Router('claims-test')
  router.get('/claims/:id', async ({ params }) => json(await service.get(member(ID_B), params.id)))
  const original = console.error
  console.error = () => {}
  try {
    const response = await router.handle(new Request('https://x.test/claims-test/claims/c1'))
    const text = await response.text()
    assert.equal(response.status, 500)
    assert.ok(!text.includes('private.claims'))
    assert.ok(!text.includes('Error:'))
  } finally {
    console.error = original
  }
})

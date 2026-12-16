import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ItemService } from '../items-service/service.ts'
import type { ItemStore } from '../items-service/repository.ts'
import { json, Router } from '../_shared/http.ts'
import { auditSpy, fakeDb, ID_A, ID_ADMIN, ID_B, ITEM_ID, member } from './helpers.ts'
import { Image } from 'imagescript'

function setup(initial: Record<string, any> = {}, overrides: Record<string, any> = {}) {
  const rows: Record<string, any> = { [ITEM_ID]: { id: ITEM_ID, owner_id: ID_A, title: 't', type: 'lost', category: 'c', location: 'l', description: '', status: 'pending', photo_path: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', ...initial } }
  const serviceCalls: any[] = []
  const audit = auditSpy()
  const store: ItemStore = {
    list: async () => ({ rows: Object.values(rows), total: 1 }),
    find: async (id) => overrides.find ? overrides.find(id) : rows[id] ?? null,
    findForUpdate: async (id) => rows[id] ?? null,
    insert: async (owner, d) => (rows.new = { id: 'new', owner_id: owner, status: 'pending' as const, photo_path: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', ...d }),
    update: async (id, d) => Object.assign(rows[id], d),
    setStatus: async (id, s) => Object.assign(rows[id], { status: s }),
    setPhoto: async (id, p) => {
      if (overrides.setPhoto) return overrides.setPhoto(id, p)
      rows[id] = { ...rows[id], photo_path: p, updated_at: '2026-01-02T00:00:00Z' }
      return rows[id]
    },
    remove: async (id) => delete rows[id],
    wasClaimedBy: async (id, claimId) => audit.calls.some((entry) =>
      entry.targetId === id && entry.meta?.claim_id === claimId && entry.meta?.to === 'claimed'),
  }
  const removed: string[] = []
  const uploaded: string[] = []
  const service = new ItemService({
    db: fakeDb, repo: () => store, audit: audit as any,
    storage: {
      upload: async (p: string, bytes: Uint8Array, mime: string) => {
        if (overrides.uploadPhoto) await overrides.uploadPhoto(p, bytes, mime)
        uploaded.push(p)
      },
      remove: async (p) => void removed.push(p),
      signedUrl: async (p) => `https://signed.test/${p}`,
    },
    services: { call: async (...args: any[]) => {
      serviceCalls.push(args)
      if (overrides.serviceCall) return overrides.serviceCall(...args)
      return { rejected: 0 }
    } },
  })
  return { service, rows, audit, removed, uploaded, serviceCalls }
}
const body = { title: 'Bottle', type: 'lost', category: 'Bottle', location: 'Library', description: '' }
const status = (e: any, n: number) => e.status === n

test("another member cannot see someone's pending item (404, not 403)", async () => {
  const { service } = setup()
  await assert.rejects(service.get(member(ID_B), ITEM_ID), (e) => status(e, 404))
})
test('the owner and an admin can see a pending item', async () => {
  const { service } = setup()
  assert.equal((await service.get(member(ID_A), ITEM_ID)).id, ITEM_ID)
  assert.equal((await service.get(member(ID_ADMIN, 'admin'), ITEM_ID)).id, ITEM_ID)
})
test('a verified item is visible to every member, but only its owner-or-admin can edit', async () => {
  const { service } = setup({ status: 'verified' })
  assert.equal((await service.get(member(ID_B), ITEM_ID)).id, ITEM_ID)
  await assert.rejects(service.update(member(ID_B), ITEM_ID, body), (e) => status(e, 403))
  await assert.rejects(service.update(member(ID_A), ITEM_ID, body), (e) => status(e, 403)) // owner, but no longer pending
})
test('the owner can edit and delete a pending item', async () => {
  const { service, rows } = setup()
  assert.equal((await service.update(member(ID_A), ITEM_ID, { ...body, title: 'New' })).title, 'New')
  await service.remove(member(ID_A), ITEM_ID)
  assert.equal(rows[ITEM_ID], undefined)
})
test('an admin edit and delete are written to the audit log', async () => {
  const { service, audit } = setup({ status: 'verified' })
  await service.update(member(ID_ADMIN, 'admin'), ITEM_ID, body)
  await service.remove(member(ID_ADMIN, 'admin'), ITEM_ID)
  assert.deepEqual(audit.calls.map((c) => c.action), ['item.admin_edit', 'item.admin_delete'])
})
test('status changes follow the allowed steps and are audited', async () => {
  const { service, audit } = setup()
  await service.changeStatus(member(ID_ADMIN, 'admin'), ITEM_ID, { status: 'verified' })
  assert.equal(audit.calls[0].action, 'item.verify')
  await assert.rejects(service.changeStatus(member(ID_ADMIN, 'admin'), ITEM_ID, { status: 'returned' }), (e) => status(e, 409))
  await assert.rejects(service.changeStatus(member(ID_ADMIN, 'admin'), ITEM_ID, { status: 'bogus' }), (e) => status(e, 422))
})
test('create validates input and ignores any owner sent by the client', async () => {
  const { service, rows } = setup()
  await assert.rejects(service.create(member(ID_A), { ...body, title: '' }), (e) => status(e, 422))
  await service.create(member(ID_A), { ...body, owner_id: ID_B })
  assert.equal(rows.new.owner_id, ID_A)
})
test('the response gives a signed URL and never the raw storage path', async () => {
  const { service } = setup({ photo_path: 'items/x/y.png', status: 'verified' })
  const dto: any = await service.get(member(ID_B), ITEM_ID)
  assert.ok(dto.photo_url.startsWith('https://signed.test/'))
  assert.equal('photo_path' in dto, false)
})
test('deleting an item removes its photo', async () => {
  const { service, removed, serviceCalls } = setup({ photo_path: 'items/x/y.png' })
  await service.remove(member(ID_A), ITEM_ID)
  assert.deepEqual(removed, ['items/x/y.png'])
  assert.equal(serviceCalls[0][0], 'claims-service')
  assert.equal(serviceCalls[0][1], `/internal/items/${ITEM_ID}/closed`)
})
test('item deletion still succeeds and logs when claims service is unavailable', async () => {
  const { service, rows } = setup({}, { serviceCall: async () => { throw new Error('claims unavailable') } })
  const errors: unknown[] = []
  const original = console.error
  console.error = (...args) => errors.push(args[0])
  try {
    await service.remove(member(ID_A), ITEM_ID)
  } finally {
    console.error = original
  }
  assert.equal(rows[ITEM_ID], undefined)
  assert.equal(errors[0], 'pending claims could not be closed after item deletion')
})
test('internal claim status retries are idempotent only for their own claim id', async () => {
  const { service, audit } = setup({ status: 'verified' })
  const options = {
    internal: true,
    claimId: 'claim-1',
  }
  await service.changeStatus(member(ID_ADMIN, 'admin'), ITEM_ID, { status: 'claimed' }, options)
  const retry = await service.changeStatus(member(ID_ADMIN, 'admin'), ITEM_ID, { status: 'claimed' }, options)
  assert.equal(retry.status, 'claimed')
  await assert.rejects(
    service.changeStatus(member(ID_ADMIN, 'admin'), ITEM_ID, { status: 'claimed' }, { ...options, claimId: 'another-claim' }),
    (error) => status(error, 409),
  )
  assert.equal(audit.calls.length, 1)
})
test('an unexpected item service error is returned as a generic response', async () => {
  const { service } = setup({}, { find: async () => { throw new Error('select private.items') } })
  const router = new Router('items-test')
  router.get('/items/:id', async () => json(await service.get(member(ID_A), ITEM_ID)))
  const original = console.error
  console.error = () => {}
  try {
    const response = await router.handle(new Request('https://x.test/items-test/items/x'))
    const text = await response.text()
    assert.equal(response.status, 500)
    assert.ok(!text.includes('private.items'))
    assert.ok(!text.includes('Error:'))
  } finally {
    console.error = original
  }
})
test("another member cannot upload to someone else's item", async () => {
  const { service } = setup({ status: 'verified' })
  const form = new FormData()
  form.append('photo', new File([new Uint8Array([0xff, 0xd8, 0xff, 0])], 'a.jpg'))
  await assert.rejects(service.setPhoto(member(ID_B), ITEM_ID, new Request('https://x.test', { method: 'PUT', body: form })), (e) => status(e, 403))
})

test('photo upload failure does not update the database', async () => {
  const { service, rows } = setup({}, { uploadPhoto: async () => { throw new Error('storage unavailable') } })
  const png = await new Image(2, 2).encodePNG()
  const form = new FormData()
  form.append('photo', new File([png], 'a.png', { type: 'image/png' }))
  await assert.rejects(
    service.setPhoto(member(ID_A), ITEM_ID, new Request('https://x.test', { method: 'PUT', body: form })),
    (e) => e instanceof Error,
  )
  assert.equal(rows[ITEM_ID].photo_path, null)
})

test('database photo replacement failure removes only the new object and preserves the old photo', async () => {
  const oldPath = 'items/a/old.png'
  const { service, rows, removed } = setup(
    { photo_path: oldPath },
    { setPhoto: async () => { throw new Error('database unavailable') } },
  )
  const png = await new Image(2, 2).encodePNG()
  const form = new FormData()
  form.append('photo', new File([png], 'a.png', { type: 'image/png' }))
  await assert.rejects(
    service.setPhoto(member(ID_A), ITEM_ID, new Request('https://x.test', { method: 'PUT', body: form })),
    (e) => e instanceof Error,
  )
  assert.equal(rows[ITEM_ID].photo_path, oldPath)
  assert.equal(removed.length, 1)
  assert.ok(removed[0] !== oldPath)
})

test('successful photo replacement removes the previous valid photo', async () => {
  const oldPath = 'items/a/old.png'
  const { service, uploaded, removed } = setup({ photo_path: oldPath })
  const png = await new Image(2, 2).encodePNG()
  const form = new FormData()
  form.append('photo', new File([png], 'a.png', { type: 'image/png' }))
  await service.setPhoto(member(ID_A), ITEM_ID, new Request('https://x.test', { method: 'PUT', body: form }))
  assert.equal(uploaded.length, 1)
  assert.ok(uploaded[0].startsWith(`items/${ITEM_ID}/`))
  assert.deepEqual(removed, [oldPath])
})

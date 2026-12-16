import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WebhookProcessor } from '../webhook-claim-created/processor.ts'
import { WebhookDeliveryRepository } from '../webhook-claim-created/deliveries.ts'
import type { DeliveryRecord, WebhookEventType } from '../webhook-claim-created/deliveries.ts'
import { ID_A } from './helpers.ts'


test('delivery repository stores dry-run separately from the Resend provider', async () => {
  const updates: Array<{ query: string; params: unknown[] }> = []
  const contexts: unknown[] = []

  const repository = new WebhookDeliveryRepository({
    query: async () => {
      throw new Error('Direct database query should not be used')
    },
    transaction: async (
      fn: (tx: {
        query: (query: string, params?: unknown[]) => Promise<unknown[]>
      }) => Promise<unknown>,
      context?: unknown,
    ) => {
      contexts.push(context)

      const tx = {
        query: async (query: string, params: unknown[] = []) => {
          updates.push({ query, params })
          return []
        },
      }

      return await fn(tx)
    },
  } as never)

  await repository.complete('dry-run-delivery', 'dry_run', 'email_dry_run')
  await repository.complete('sent-delivery', 'sent', null)

  assert.deepEqual(updates.map(({ params }) => params), [
    ['dry-run-delivery', 'dry_run', 'email_dry_run', 'dry_run'],
    ['sent-delivery', 'sent', null, 'resend'],
  ])

  assert.ok(updates.every(({ query }) => query.includes('provider = $4')))

  assert.deepEqual(contexts, [
    { actorType: 'service', serviceName: 'webhook' },
    { actorType: 'service', serviceName: 'webhook' },
  ])
})


test('duplicate claim_id and event deliveries do not notify twice', async () => {
  const records = new Map<string, DeliveryRecord>()
  let nextId = 0
  let accountLookups = 0
  let emailsSent = 0
  const processor = new WebhookProcessor({
    deliveries: {
      reserve: async (claimId: string, event: WebhookEventType) => {
        const key = `${claimId}:${event}`
        const previous = records.get(key)
        if (previous) return { id: null, previous }
        const reservation = { id: `delivery-${++nextId}`, status: 'failed' as const, reason: 'processing' }
        records.set(key, reservation)
        return { id: reservation.id, previous: null }
      },
      complete: async (id, status, reason) => {
        const record = [...records.values()].find((entry) => entry.id === id)
        assert.ok(record)
        record.status = status
        record.reason = reason
      },
    },
    services: {
      call: async () => {
        accountLookups++
        return { email: 'owner@example.test', notify_claim_email: true }
      },
    } as never,
    email: {
      send: async () => {
        emailsSent++
        return { status: 'sent', id: 'email-1' }
      },
    } as never,
  })
  const event = {
    event: 'claim.created' as const,
    claim_id: 'claim-1',
    item_id: 'item-1',
    item_title: 'Bottle',
    owner_id: ID_A,
  }

  assert.deepEqual(await processor.deliver(event), { delivered: true, skipped: false })
  assert.deepEqual(await processor.deliver(event), { delivered: true, skipped: false, duplicate: true })
  assert.equal(records.get('claim-1:claim.created')?.status, 'sent')
  assert.equal(accountLookups, 1)
  assert.equal(emailsSent, 1)
})

test('dry-run is persisted distinctly and never reported as delivered', async () => {
  const records = new Map<string, DeliveryRecord>()
  const processor = new WebhookProcessor({
    deliveries: {
      reserve: async (claimId: string, event: WebhookEventType) => {
        const key = `${claimId}:${event}`
        const previous = records.get(key)
        if (previous) return { id: null, previous }
        const reservation = { id: 'dry-run-delivery', status: 'failed' as const, reason: 'processing' }
        records.set(key, reservation)
        return { id: reservation.id, previous: null }
      },
      complete: async (id, status, reason) => {
        const record = [...records.values()].find((entry) => entry.id === id)
        assert.ok(record)
        record.status = status
        record.reason = reason
      },
    },
    services: { call: async () => ({ email: 'owner@example.test', notify_claim_email: true }) } as never,
    email: { send: async () => ({ status: 'dry_run', id: 'dry-run' }) } as never,
  })
  const event = {
    event: 'claim.created' as const,
    claim_id: 'dry-run-claim',
    item_id: 'dry-run-item',
    item_title: 'Bottle',
    owner_id: ID_A,
  }

  assert.deepEqual(await processor.deliver(event), { delivered: false, skipped: false, dry_run: true })
  assert.equal(records.get('dry-run-claim:claim.created')?.status, 'dry_run')
  assert.deepEqual(await processor.deliver(event), {
    delivered: false,
    skipped: false,
    dry_run: true,
    duplicate: true,
  })
})

test('preference-off remains skipped without attempting email', async () => {
  let emailCalls = 0
  let completed: { status: string; reason: string | null } | undefined
  const processor = new WebhookProcessor({
    deliveries: {
      reserve: async () => ({ id: 'skipped-delivery', previous: null }),
      complete: async (_id, status, reason) => { completed = { status, reason } },
    },
    services: { call: async () => ({ email: 'owner@example.test', notify_claim_email: false }) } as never,
    email: { send: async () => { emailCalls++; return { status: 'sent', id: 'provider-id' } } } as never,
  })

  assert.deepEqual(await processor.deliver({
    event: 'claim.created',
    claim_id: 'skipped-claim',
    item_id: 'skipped-item',
    item_title: 'Bottle',
    owner_id: ID_A,
  }), { delivered: false, skipped: true, reason: 'preference' })
  assert.deepEqual(completed, { status: 'skipped', reason: 'preference' })
  assert.equal(emailCalls, 0)
})

test('email errors remain failed', async () => {
  let completed: { status: string; reason: string | null } | undefined
  const processor = new WebhookProcessor({
    deliveries: {
      reserve: async () => ({ id: 'failed-delivery', previous: null }),
      complete: async (_id, status, reason) => { completed = { status, reason } },
    },
    services: { call: async () => ({ email: 'owner@example.test', notify_claim_email: true }) } as never,
    email: { send: async () => { throw new Error('provider failure') } } as never,
  })

  await assert.rejects(processor.deliver({
    event: 'claim.created',
    claim_id: 'failed-claim',
    item_id: 'failed-item',
    item_title: 'Bottle',
    owner_id: ID_A,
  }))
  assert.deepEqual(completed, { status: 'failed', reason: 'unknown' })
})

test('deduplication is scoped to the claim and event pair', async () => {
  const seen = new Set<string>()
  let sends = 0
  const processor = new WebhookProcessor({
    deliveries: {
      reserve: async (claimId: string, event: WebhookEventType) => {
        const key = `${claimId}:${event}`
        if (seen.has(key)) {
          return { id: null, previous: { id: key, status: 'sent', reason: null } }
        }
        seen.add(key)
        return { id: key, previous: null }
      },
      complete: async () => {},
    },
    services: { call: async () => ({ email: 'owner@example.test', notify_claim_email: true }) } as never,
    email: { send: async () => { sends++; return { status: 'sent', id: 'email' } } } as never,
  })
  const common = { claim_id: 'claim-2', item_id: 'item-2', item_title: 'Keys', owner_id: ID_A }
  await processor.deliver({ ...common, event: 'claim.created' })
  await processor.deliver({ ...common, event: 'integration.test' })
  assert.equal(sends, 2)
})

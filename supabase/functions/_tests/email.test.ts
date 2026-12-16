import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AppError } from '../_shared/errors.ts'
import { EmailClient } from '../_shared/email.ts'

const message = { to: 'owner@example.test', subject: 'Test', text: 'Test message' }

test('EmailClient dry-run returns a sentinel without calling the provider', async () => {
  let fetchCalls = 0
  const client = new EmailClient(
    async () => {
      fetchCalls++
      throw new Error('fetch must not be called in dry-run mode')
    },
    (name) => name === 'EMAIL_DRY_RUN' ? 'true' : '',
  )

  assert.deepEqual(await client.send(message), { status: 'dry_run', id: 'dry-run' })
  assert.equal(fetchCalls, 0)
})

test('EmailClient reports provider acceptance as sent', async () => {
  let fetchCalls = 0
  const client = new EmailClient(
    async () => {
      fetchCalls++
      return new Response(JSON.stringify({ id: 'provider-id' }), { status: 200 })
    },
    (name) => name === 'RESEND_API_KEY' ? 'test-key' : '',
  )

  assert.deepEqual(await client.send(message), { status: 'sent', id: 'provider-id' })
  assert.equal(fetchCalls, 1)
})

test('EmailClient without dry-run or an API key still returns 503', async () => {
  let fetchCalls = 0
  const client = new EmailClient(
    async () => {
      fetchCalls++
      throw new Error('fetch must not be called without an API key')
    },
    () => '',
  )

  await assert.rejects(client.send(message), (error: unknown) =>
    error instanceof AppError && error.status === 503
  )
  assert.equal(fetchCalls, 0)
})

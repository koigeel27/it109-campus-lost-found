import { test } from 'node:test'
import assert from 'node:assert/strict'
import { signBody, verifySignature } from '../_shared/signing.ts'

const secret = 'test-secret'
const body = '{"claim_id":"1"}'
const rejects = (p: Promise<unknown>) => assert.rejects(p, (e: any) => e.status === 401)

test('a valid signature passes', async () => {
  const h = await signBody(secret, body)
  await verifySignature(secret, h, body)
})
test('a wrong secret fails', async () => {
  await rejects(verifySignature('other', await signBody(secret, body), body))
})
test('a tampered body fails', async () => {
  await rejects(verifySignature(secret, await signBody(secret, body), '{"claim_id":"2"}'))
})
test('an old timestamp (replay) fails', async () => {
  const old = Math.floor(Date.now() / 1000) - 3600
  await rejects(verifySignature(secret, await signBody(secret, body, old), body))
})
test('a missing header fails', async () => {
  await rejects(verifySignature(secret, null, body))
})
test('a malformed header fails', async () => {
  await rejects(verifySignature(secret, 'garbage', body))
})
test('no configured secret fails closed', async () => {
  await assert.rejects(verifySignature('', 't=1,v1=a', body), (e: any) => e.status === 500)
})

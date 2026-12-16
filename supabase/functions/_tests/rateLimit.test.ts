import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RateLimiter } from '../_shared/rateLimit.ts'

test('requests over the limit get 429 with Retry-After', () => {
  const l = new RateLimiter(2, 1000)
  l.check('u', 0); l.check('u', 1)
  assert.throws(() => l.check('u', 2), (e: any) => e.status === 429 && Number(e.headers['Retry-After']) >= 1)
})
test('the limit resets after the window', () => {
  const l = new RateLimiter(1, 1000)
  l.check('u', 0)
  assert.throws(() => l.check('u', 10))
  assert.doesNotThrow(() => l.check('u', 1500))
})
test('users are counted separately', () => {
  const l = new RateLimiter(1, 1000)
  l.check('a', 0)
  assert.doesNotThrow(() => l.check('b', 0))
})

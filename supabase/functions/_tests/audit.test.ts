import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanMeta } from '../_shared/audit.ts'

test('audit meta keeps ids and statuses only', () => {
  const meta = cleanMeta({ from: 'pending', to: 'verified', item_id: 'abc', email: 'a@b.c', token: 't', message: 'hi', phone: '1', nested: { a: 1 } })
  assert.deepEqual(meta, { from: 'pending', to: 'verified', item_id: 'abc' })
})

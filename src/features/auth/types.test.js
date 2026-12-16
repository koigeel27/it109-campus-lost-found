import { describe, expect, it } from 'vitest'
import { roleOf } from './types.js'

describe('roleOf', () => {
  it('reads admin from app_metadata', () => expect(roleOf({ app_metadata: { role: 'admin' } })).toBe('admin'))
  it('ignores user_metadata, which users can edit', () => expect(roleOf({ user_metadata: { role: 'admin' } })).toBe('member'))
  it('defaults to member', () => expect(roleOf(null)).toBe('member'))
})

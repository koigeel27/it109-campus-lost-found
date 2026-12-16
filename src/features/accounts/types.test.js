import { describe, expect, it } from 'vitest'
import { Profile } from './types.js'

describe('Profile model', () => {
  it('detects admins', () => expect(Profile.from({ role: 'admin' }).isAdmin).toBe(true))
  it('falls back from name to email', () => {
    expect(Profile.from({ full_name: '', email: 'a@b.c' }).displayName).toBe('a@b.c')
    expect(Profile.from({}).displayName).toBe('Campus member')
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock('../../../lib/supabase.js', () => ({
  supabase: { auth },
}))

import { AuthApi } from './AuthApi.js'

describe('AuthApi password operations', () => {
  beforeEach(() => vi.clearAllMocks())

  it('requests recovery through Supabase with the reset redirect', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: null })
    vi.stubGlobal('window', { location: { origin: 'http://localhost:5173' } })
    await new AuthApi().requestPasswordReset('member@example.com')
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('member@example.com', {
      redirectTo: 'http://localhost:5173/reset-password',
    })
  })

  it('updates a password through Supabase Auth', async () => {
    auth.updateUser.mockResolvedValue({ error: null })
    await new AuthApi().updatePassword('Strong!Password12')
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'Strong!Password12' })
  })

  it('propagates recovery errors without exposing them', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: new Error('provider details') })
    vi.stubGlobal('window', { location: { origin: 'http://localhost:5173' } })
    await expect(new AuthApi().requestPasswordReset('member@example.com')).rejects.toThrow('provider details')
  })
})

import { supabase } from '../../../lib/supabase.js'

// Thin wrapper around Supabase Auth so pages never call the SDK directly.
export class AuthApi {
  async signIn(email, password) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
  }

  // Returns true when a session started, false when email confirmation is needed.
  async signUp(email, password, fullName) {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } })
    if (error) throw error
    return Boolean(data.session)
  }

  async signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) console.error(error)
  }

  async requestPasswordReset(email) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) throw error
  }

  async updatePassword(password) {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw error
  }
}

export const authApi = new AuthApi()

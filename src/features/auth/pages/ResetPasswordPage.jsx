import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../../lib/supabase.js'
import { authApi } from '../api/AuthApi.js'
import { MIN_PASSWORD_LENGTH, passwordProblems } from '../types.js'

export function ResetPasswordPage() {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)

  useEffect(() => {
    let active = true
    let recoverySeen = false
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      if (event === 'PASSWORD_RECOVERY' && session) {
        recoverySeen = true
        setReady(true)
        setMessage('')
      }
    })
    const timer = window.setTimeout(() => {
      if (!active || recoverySeen) return
      setReady(false)
      setIsError(true)
      setMessage('This password-reset link is invalid or has expired. Request a new link.')
    }, 500)
    return () => {
      active = false
      window.clearTimeout(timer)
      data.subscription.unsubscribe()
    }
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    if (busy) return
    const problems = passwordProblems(password)
    if (problems.length) {
      setIsError(true)
      setMessage(`Password is not strong enough. ${problems.join('. ')}.`)
      return
    }
    if (password !== confirmation) {
      setIsError(true)
      setMessage('Password confirmation does not match.')
      return
    }
    setBusy(true)
    setIsError(false)
    setMessage('')
    try {
      await authApi.updatePassword(password)
      setIsError(false)
      setMessage('Password updated successfully. You can continue to the dashboard.')
    } catch {
      setIsError(true)
      setMessage('The password could not be updated. The reset link may have expired.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="card">
      <h1>Set a new password</h1>
      {ready ? (
        <form onSubmit={handleSubmit}>
          <label>
            <span>New password <span className="required-mark" aria-hidden="true">*</span></span>
            <input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} required aria-required="true" minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" aria-invalid={isError && Boolean(message)} aria-describedby={message ? 'reset-password-message' : undefined} />
          </label>
          <button type="button" className="link password-toggle" aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>
            {showPassword ? 'Hide password' : 'Show password'}
          </button>
          <p className="ui-help">Use 12+ characters with uppercase, lowercase, a number and a symbol.</p>
          <label>
            <span>Confirm new password <span className="required-mark" aria-hidden="true">*</span></span>
            <input type={showPassword ? 'text' : 'password'} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required aria-required="true" minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" aria-invalid={isError && Boolean(message)} aria-describedby={message ? 'reset-password-message' : undefined} />
          </label>
          <button type="submit" className="ui-form-submit" disabled={busy} aria-busy={busy}>
            {busy && <span className="ui-btn-spinner" aria-hidden="true" />}
            {busy ? 'Updating...' : 'Update password'}
          </button>
        </form>
      ) : (
        !message && <p>Checking the password-reset link...</p>
      )}
      {message && <p id="reset-password-message" className={isError ? 'message' : 'message ok'} role={isError ? 'alert' : 'status'}>{message}</p>}
      <Link className="link" to="/login">Back to log in</Link>
    </main>
  )
}

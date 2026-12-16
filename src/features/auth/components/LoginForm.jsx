import { useState } from 'react'
import { authApi } from '../api/AuthApi.js'
import { MIN_PASSWORD_LENGTH, passwordProblems, passwordStrength } from '../types.js'

export function LoginForm() {
  const [mode, setMode] = useState('login')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(true)
  const [busy, setBusy] = useState(false)
  const strength = passwordStrength(password)
  const problems = passwordProblems(password)

  function switchMode(next) {
    setMode(next)
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setMessage('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (busy) return
    setMessage('')

    if (mode === 'signup' && problems.length > 0) {
      setIsError(true)
      setMessage(`Password is not strong enough. ${problems.join('. ')}.`)
      return
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setIsError(true)
      setMessage('Password confirmation does not match.')
      return
    }

    setBusy(true)
    try {
      if (mode === 'signup') {
        const started = await authApi.signUp(email, password, fullName.trim())
        setIsError(false)
        setMessage(started ? 'Account created and logged in.' : 'Account created. Check your email to confirm it, then log in.')
      } else if (mode === 'forgot') {
        await authApi.requestPasswordReset(email)
        setIsError(false)
        setMessage('If that email is registered, a password-reset link has been sent.')
      } else {
        await authApi.signIn(email, password)
      }
    } catch {
      setIsError(true)
      if (mode === 'signup') setMessage('Could not create the account. Try another email or a stronger password.')
      else if (mode === 'forgot') setMessage('The password-reset request could not be sent.')
      else setMessage('Could not log you in. Check your email and password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <p className="sub">{mode === 'login' ? 'Log in to continue' : mode === 'signup' ? 'Create your account' : 'Reset your password'}</p>
      <form onSubmit={handleSubmit} aria-busy={busy} aria-describedby={message ? 'login-message' : undefined}>
        {mode === 'signup' && (
          <label>
            <span>Full name <span className="required-mark" aria-hidden="true">*</span></span>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} required aria-required="true" maxLength={80} autoComplete="name" />
          </label>
        )}
        <label>
          <span>Email <span className="required-mark" aria-hidden="true">*</span></span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required aria-required="true" autoComplete="email" />
        </label>
        {mode !== 'forgot' && (
          <div className="password-field">
            <label htmlFor="auth-password">
              <span>Password <span className="required-mark" aria-hidden="true">*</span></span>
            </label>
            <span className="password-input-row">
              <input id="auth-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} required aria-required="true" minLength={mode === 'signup' ? MIN_PASSWORD_LENGTH : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
              <button type="button" className="link password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </span>
          </div>
        )}
        {mode === 'signup' && (
          <>
            <p className="ui-help">Password: 12+ characters with uppercase, lowercase, a number and a symbol.</p>
            {password && <p className={`password-strength password-strength-${strength.tone}`}>Strength: {strength.label}</p>}
            <label>
              <span>Confirm password <span className="required-mark" aria-hidden="true">*</span></span>
              <input type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required aria-required="true" minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" />
            </label>
          </>
        )}
        <button type="submit" disabled={busy} aria-busy={busy}>
          {busy && <span className="ui-btn-spinner" aria-hidden="true" />}
          {busy ? 'Please wait...' : mode === 'login' ? 'Log in' : mode === 'signup' ? 'Sign up' : 'Send reset link'}
        </button>
      </form>
      <div aria-live="polite">{message && <p id="login-message" className={isError ? 'message' : 'message ok'} role={isError ? 'alert' : 'status'}>{message}</p>}</div>
      {mode === 'login' ? (
        <div className="auth-links">
          <button type="button" className="link" onClick={() => switchMode('signup')}>No account yet? Sign up</button>
          <button type="button" className="link" onClick={() => switchMode('forgot')}>Forgot password?</button>
        </div>
      ) : (
        <button type="button" className="link" onClick={() => switchMode('login')}>Back to log in</button>
      )}
    </>
  )
}

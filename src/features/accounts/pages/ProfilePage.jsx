import { useEffect, useState } from 'react'
import { authApi } from '../../auth/index.js'
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog.jsx'
import { Badge, ErrorNotice, Spinner } from '../../../shared/ui/Feedback.jsx'
import { useToast } from '../../../shared/ui/Toast.jsx'
import { useAsync } from '../../../shared/hooks.js'
import { accountsApi } from '../api/AccountsApi.js'
import { NotificationSwitch } from '../components/NotificationSwitch.jsx'
import { MIN_PASSWORD_LENGTH, passwordProblems } from '../../auth/types.js'

export function ProfilePage() {
  const { notify } = useToast()
  const { data: profile, loading, error, reload } = useAsync(() => accountsApi.me(), [])
  const [name, setName] = useState('')
  const [notifyOn, setNotifyOn] = useState(true)
  const [busy, setBusy] = useState(false)
  const [fieldError, setFieldError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [passwordMessage, setPasswordMessage] = useState('')
  const [passwordError, setPasswordError] = useState(false)

  useEffect(() => {
    if (profile) { setName(profile.full_name); setNotifyOn(profile.notify_claim_email) }
  }, [profile])

  if (loading) return <Spinner label="Loading profile..." />
  if (error) return <ErrorNotice onRetry={reload}>{error}</ErrorNotice>

  async function saveName(event) {
    event.preventDefault()
    setBusy(true)
    setFieldError('')
    try {
      await accountsApi.updateMe({ full_name: name })
      notify('Profile saved.')
    } catch (err) {
      setFieldError(err.details?.full_name ?? err.message)
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function toggle(next) {
    setNotifyOn(next) // optimistic; rolled back if the save fails
    try {
      await accountsApi.updateMe({ notify_claim_email: next })
      notify(next ? 'Claim emails are on.' : 'Claim emails are off.')
    } catch (err) {
      setNotifyOn(!next)
      notify(err.message, 'error')
    }
  }

  async function deleteAccount() {
    setBusy(true)
    try {
      await accountsApi.deleteMe()
      await authApi.signOut()
    } catch (err) {
      notify(err.message, 'error')
      setBusy(false)
      setConfirming(false)
    }
  }

  async function changePassword(event) {
    event.preventDefault()
    if (busy) return
    const problems = passwordProblems(newPassword)
    if (problems.length) {
      setPasswordError(true)
      setPasswordMessage(`Password is not strong enough. ${problems.join('. ')}.`)
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError(true)
      setPasswordMessage('Password confirmation does not match.')
      return
    }
    setBusy(true)
    setPasswordMessage('')
    setPasswordError(false)
    try {
      await authApi.updatePassword(newPassword)
      setPasswordError(false)
      setPasswordMessage('Password updated successfully.')
      setNewPassword('')
      setConfirmPassword('')
    } catch {
      setPasswordError(true)
      setPasswordMessage('The password could not be updated. The current session may have expired.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h1 className="ui-page-title">Profile</h1>
      <section className="ui-panel" aria-labelledby="account-h">
        <h2 id="account-h">Your account</h2>
        <p className="ui-row"><span>{profile.email}</span> <Badge tone={profile.isAdmin ? 'accent' : 'neutral'}>{profile.isAdmin ? 'Admin' : 'Member'}</Badge></p>
        <p className="ui-help">Joined {profile.joinedLabel}</p>
        <form onSubmit={saveName}>
          <label>
            <span>Full name <span className="required-mark" aria-hidden="true">*</span></span>
            <input value={name} maxLength={80} required aria-required="true" onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? 'name-error' : undefined} />
          </label>
          {fieldError && <p id="name-error" className="ui-error-text">{fieldError}</p>}
          <div className="ui-actions"><button type="submit" className="ui-btn ui-form-submit" disabled={busy} aria-busy={busy}>{busy && <span className="ui-btn-spinner" aria-hidden="true" />}Save name</button></div>
        </form>
      </section>

      <section className="ui-panel" aria-labelledby="notify-h">
        <h2 id="notify-h">Notifications</h2>
        <NotificationSwitch checked={notifyOn} onChange={toggle} />
      </section>

      <section className="ui-panel" aria-labelledby="password-h">
        <h2 id="password-h">Change password</h2>
        <form onSubmit={changePassword}>
          <label>
            <span>New password <span className="required-mark" aria-hidden="true">*</span></span>
            <input type={showPassword ? 'text' : 'password'} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required aria-required="true" minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" aria-invalid={passwordError} aria-describedby={passwordMessage ? 'password-message' : undefined} />
          </label>
          <button type="button" className="link password-toggle" aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>{showPassword ? 'Hide password' : 'Show password'}</button>
          <p className="ui-help">Use 12+ characters with uppercase, lowercase, a number and a symbol.</p>
          <label>
            <span>Confirm new password <span className="required-mark" aria-hidden="true">*</span></span>
            <input type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required aria-required="true" minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" aria-invalid={passwordError} aria-describedby={passwordMessage ? 'password-message' : undefined} />
          </label>
          {passwordMessage && <p id="password-message" className={passwordError ? 'ui-error-text' : 'ui-help'} role={passwordError ? 'alert' : 'status'}>{passwordMessage}</p>}
          <div className="ui-actions"><button type="submit" className="ui-btn ui-form-submit" disabled={busy} aria-busy={busy}>{busy && <span className="ui-btn-spinner" aria-hidden="true" />}{busy ? 'Updating...' : 'Update password'}</button></div>
        </form>
      </section>

      <section className="ui-panel" aria-labelledby="danger-h">
        <h2 id="danger-h">Delete account</h2>
        <p className="ui-help">This removes your profile and sign-in. Items you reported are removed with it.</p>
        <div className="ui-actions"><button type="button" className="ui-btn ui-btn-danger" onClick={() => setConfirming(true)}>Delete my account</button></div>
      </section>

      {confirming && <ConfirmDialog title="Delete your account?" message="This cannot be undone." confirmLabel="Delete account" busy={busy} onConfirm={deleteAccount} onCancel={() => setConfirming(false)} />}
    </>
  )
}

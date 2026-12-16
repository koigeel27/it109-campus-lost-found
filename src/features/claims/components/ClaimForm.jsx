import { useState } from 'react'
import { Modal } from '../../../shared/ui/Modal.jsx'
import { useToast } from '../../../shared/ui/Toast.jsx'
import { claimsApi } from '../api/ClaimsApi.js'
import { getNotificationText, MAX_CLAIM_MESSAGE } from '../types.js'

export function ClaimForm({ item, onCreated }) {
  const { notify } = useToast()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [open, setOpen] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { notification } = await claimsApi.create(item.id, message)
      notify(`Claim sent. ${getNotificationText(notification?.status)}`)
      setDone(true)
      onCreated?.()
    } catch (err) {
      setError(err.details?.message ?? err.message)
    } finally {
      setBusy(false)
    }
  }

  if (done) return <p className="ui-notice" role="status">Your claim was sent. Track it under Claims.</p>

  return (
    <>
      <button type="button" className="ui-btn claim-open-button" aria-haspopup="dialog" aria-expanded={open} aria-controls="claim-dialog" onClick={() => setOpen(true)}>
        Claim this item
      </button>
      {open && (
        <Modal id="claim-dialog" title="Is this yours?" titleId="claim-title" onClose={() => setOpen(false)} closeOnEscape={!busy} closeOnBackdrop={!busy}>
          <form className="ui-claim-form ui-claim-form-dialog" onSubmit={submit} aria-labelledby="claim-title" aria-busy={busy}>
            <p className="ui-help">Describe something only the owner would know. An admin reviews every claim.</p>
            <label>
              <span>Your message <span className="required-mark" aria-hidden="true">*</span></span>
              <textarea required aria-required="true" maxLength={MAX_CLAIM_MESSAGE} value={message} onChange={(e) => setMessage(e.target.value)} aria-describedby={`claim-count${error ? ' claim-error' : ''}`} />
            </label>
            <p id="claim-count" className="ui-help">{message.length}/{MAX_CLAIM_MESSAGE}</p>
            {error && <p id="claim-error" className="ui-error-text" role="alert">{error}</p>}
            <div className="ui-actions">
              <button type="submit" className="ui-btn ui-form-submit" disabled={busy || !message.trim()} aria-busy={busy}>
                {busy && <span className="ui-btn-spinner" aria-hidden="true" />}
                {busy ? 'Sending...' : 'Submit claim'}
              </button>
              <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}

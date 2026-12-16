import { useState } from 'react'
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog.jsx'
import { Modal } from '../../../shared/ui/Modal.jsx'
import { EmptyState, ErrorNotice, Spinner } from '../../../shared/ui/Feedback.jsx'
import { useToast } from '../../../shared/ui/Toast.jsx'
import { useAsync } from '../../../shared/hooks.js'
import { claimsApi } from '../api/ClaimsApi.js'
import { ClaimCard } from '../components/ClaimCard.jsx'
import { MAX_CLAIM_MESSAGE } from '../types.js'

export function ClaimsPage() {
  const { notify } = useToast()
  const [scope, setScope] = useState('mine')
  const { data, loading, error, reload } = useAsync(() => claimsApi.list({ scope, limit: 50 }), [scope])
  const [editing, setEditing] = useState(null)
  const [text, setText] = useState('')
  const [cancelling, setCancelling] = useState(null)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')

  function handleTabKeyDown(event) {
    const tabs = ['mine', 'received']
    const currentIndex = tabs.indexOf(scope)
    let nextIndex

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % tabs.length
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = tabs.length - 1
    else return

    event.preventDefault()
    setScope(tabs[nextIndex])
    event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[nextIndex]?.focus()
  }

  async function saveEdit(event) {
    event.preventDefault()
    setBusy(true)
    setFormError('')
    try {
      await claimsApi.updateMessage(editing.id, text)
      notify('Claim updated.')
      setEditing(null)
      reload()
    } catch (err) {
      setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function cancelClaim() {
    setBusy(true)
    try {
      await claimsApi.remove(cancelling.id)
      notify('Claim cancelled.')
      setCancelling(null)
      reload()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h1 className="ui-page-title">Claims</h1>
      <div className="ui-tabs" role="tablist" aria-label="Claim lists">
        {[['mine', 'My claims'], ['received', 'On my items']].map(([value, label]) => (
          <button key={value} type="button" role="tab" tabIndex={scope === value ? 0 : -1} id={`tab-${value}`} aria-selected={scope === value} aria-controls="claims-panel" className={`ui-tab${scope === value ? ' ui-tab-active' : ''}`} onKeyDown={handleTabKeyDown} onClick={() => setScope(value)}>
            {label}
          </button>
        ))}
      </div>
      <section id="claims-panel" role="tabpanel" aria-labelledby={`tab-${scope}`}>
        <ErrorNotice onRetry={reload}>{error}</ErrorNotice>
        {loading ? <Spinner label="Loading claims..." /> : !error && (
          <>
            {data?.claims.length === 0 && (
              <EmptyState>{scope === 'mine' ? 'You have not filed any claims yet. Open an item and use "Is this yours?".' : 'Nobody has claimed your items yet.'}</EmptyState>
            )}
            <div className="ui-stack">
              {data?.claims.map((claim) => (
                <ClaimCard key={claim.id} claim={claim} showClaimant={scope === 'received'}>
                  {scope === 'mine' && claim.isPending && (
                    <>
                      <button type="button" className="ui-btn ui-btn-secondary" onClick={() => { setEditing(claim); setText(claim.message); setFormError('') }}>Edit message</button>
                      <button type="button" className="ui-btn ui-btn-danger" onClick={() => setCancelling(claim)}>Cancel claim</button>
                    </>
                  )}
                </ClaimCard>
              ))}
            </div>
          </>
        )}
      </section>

      {editing && (
        <Modal title="Edit your claim" titleId="edit-claim-title" onClose={() => setEditing(null)}>
          <form onSubmit={saveEdit} aria-busy={busy}>
            <label>
              Message
              <textarea required maxLength={MAX_CLAIM_MESSAGE} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            {formError && <p className="ui-error-text" role="alert">{formError}</p>}
            <div className="ui-actions">
              <button type="submit" className="ui-btn ui-form-submit" disabled={busy || !text.trim()} aria-busy={busy}>{busy && <span className="ui-btn-spinner" aria-hidden="true" />}{busy ? 'Saving...' : 'Save'}</button>
              <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}
      {cancelling && <ConfirmDialog title="Cancel this claim?" message="The claim will be removed. You can file a new one later." confirmLabel="Cancel claim" busy={busy} onConfirm={cancelClaim} onCancel={() => setCancelling(null)} />}
    </>
  )
}

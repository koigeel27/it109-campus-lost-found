import { useState } from 'react'
import { ClaimCard, claimsApi } from '../../claims/index.js'
import { EmptyState, ErrorNotice, Spinner } from '../../../shared/ui/Feedback.jsx'
import { useToast } from '../../../shared/ui/Toast.jsx'
import { useAsync } from '../../../shared/hooks.js'

export function ClaimReview() {
  const { notify } = useToast()
  const [status, setStatus] = useState('pending')
  const { data, loading, error, reload } = useAsync(() => claimsApi.list({ scope: 'all', status, limit: 50 }), [status])

  async function decide(claim, decision) {
    try {
      await claimsApi.decide(claim.id, decision)
      notify(`Claim ${decision}.`)
      reload()
    } catch (err) { notify(err.message, 'error') }
  }
  async function remove(claim) {
    try {
      await claimsApi.remove(claim.id)
      notify('Claim deleted.')
      reload()
    } catch (err) { notify(err.message, 'error') }
  }

  return (
    <section className="ui-panel" aria-labelledby="claims-review-h">
      <h2 id="claims-review-h">Claims</h2>
      <label className="ui-inline">
        Show
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          {['pending', 'approved', 'rejected'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
      <ErrorNotice onRetry={reload}>{error}</ErrorNotice>
      {loading ? <Spinner /> : !error && (data.claims.length === 0 ? <EmptyState>No {status} claims.</EmptyState> : (
        <div className="ui-stack">
          {data.claims.map((claim) => (
            <ClaimCard key={claim.id} claim={claim} showClaimant>
              {claim.isPending && (
                <>
                  <button type="button" className="ui-btn" onClick={() => decide(claim, 'approved')}>Approve</button>
                  <button type="button" className="ui-btn ui-btn-secondary" onClick={() => decide(claim, 'rejected')}>Reject</button>
                </>
              )}
              <button type="button" className="ui-btn ui-btn-danger" onClick={() => remove(claim)}>Delete</button>
            </ClaimCard>
          ))}
        </div>
      ))}
    </section>
  )
}

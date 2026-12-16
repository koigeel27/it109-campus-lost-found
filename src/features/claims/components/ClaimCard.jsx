import { Link } from 'react-router-dom'
import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx'

// "children" holds the action buttons the page wants to show.
export function ClaimCard({ claim, showClaimant = false, children }) {
  return (
    <article className="ui-claim-card">
      <div className="ui-row">
        <h3 className="ui-claim-title">
          <Link to={`/items/${claim.item_id}`} className="ui-card-link">{claim.item_title || 'Item'}</Link>
        </h3>
        <StatusBadge status={claim.status} label={claim.status === 'pending' ? 'Pending claim' : claim.statusLabel} />
      </div>
      {showClaimant && <p className="ui-help">From {claim.claimant_name || 'a campus member'}</p>}
      <p className="ui-claim-message">{claim.message}</p>
      <p className="ui-help">Filed {claim.createdLabel}</p>
      {children && <div className="ui-actions">{children}</div>}
    </article>
  )
}

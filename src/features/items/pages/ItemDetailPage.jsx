import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../auth/index.js'
import { ClaimForm } from '../../claims/index.js'
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog.jsx'
import { ErrorNotice, Spinner } from '../../../shared/ui/Feedback.jsx'
import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx'
import { useToast } from '../../../shared/ui/Toast.jsx'
import { useAsync } from '../../../shared/hooks.js'
import { itemsApi } from '../api/ItemsApi.js'
import { ItemEditorModal } from '../components/ItemEditorModal.jsx'

export function ItemDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, isAdmin } = useAuth()
  const { notify } = useToast()
  const { data: item, loading, error, reload } = useAsync(() => itemsApi.get(id), [id])
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  if (loading) return <Spinner label="Loading item..." />
  if (error) return (<><p><Link to="/dashboard">← Back to items</Link></p><ErrorNotice onRetry={reload}>{error}</ErrorNotice></>)

  async function remove() {
    setBusy(true)
    try {
      await itemsApi.remove(item.id)
      notify('Item deleted.')
      navigate('/dashboard')
    } catch (err) {
      notify(err.message, 'error')
      setBusy(false)
      setConfirming(false)
    }
  }

  async function verify() {
    try {
      await itemsApi.setStatus(item.id, 'verified')
      notify('Item verified.')
      reload()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  return (
    <article className="ui-detail">
      <p><Link to="/dashboard">← Back to items</Link></p>
      <div className="ui-detail-grid">
        <div className="ui-photo-frame ui-photo-large">
          {item.photo_url ? <img src={item.photo_url} alt={item.photoAlt} /> : <span className="ui-photo-empty">No photo</span>}
        </div>
        <div>
          <div className="ui-row">
            <StatusBadge status={item.type} label={item.typeLabel} />
            <StatusBadge status={item.status} label={item.status === 'pending' ? 'Pending review' : item.statusLabel} />
          </div>
          <h1 className="ui-detail-title">{item.title}</h1>
          <dl className="ui-facts">
            <div><dt>Location</dt><dd>{item.location}</dd></div>
            <div><dt>Category</dt><dd>{item.category}</dd></div>
            <div><dt>Reported</dt><dd>{item.createdLabel}</dd></div>
          </dl>
          <p className="ui-description">{item.description || 'No description was added.'}</p>

          <div className="ui-actions">
            {item.canBeEditedBy(user, isAdmin) && (
              <>
                <button type="button" className="ui-btn" onClick={() => setEditing(true)}>Edit</button>
                <button type="button" className="ui-btn ui-btn-danger" onClick={() => setConfirming(true)}>Delete</button>
              </>
            )}
            {isAdmin && item.isPending && <button type="button" className="ui-btn ui-btn-secondary" onClick={verify}>Verify item</button>}
          </div>
          {item.isPending && <p className="ui-help">This report is waiting for admin review. Only you and admins can see it.</p>}
        </div>
      </div>

      {item.canBeClaimedBy(user) && <ClaimForm item={item} />}
      {item.isVerified && item.isOwnedBy(user) && <p className="ui-help">This is your report. Claims on it appear under Claims → On my items.</p>}

      {editing && <ItemEditorModal item={item} onClose={() => setEditing(false)} onSaved={(_i, opts) => { if (!opts?.keepOpen) setEditing(false); reload() }} />}
      {confirming && <ConfirmDialog title="Delete this item?" message={`"${item.title}" will be removed for good.`} confirmLabel="Delete" busy={busy} onConfirm={remove} onCancel={() => setConfirming(false)} />}
    </article>
  )
}

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { itemsApi } from '../../items/index.js'
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog.jsx'
import { EmptyState, ErrorNotice, Spinner } from '../../../shared/ui/Feedback.jsx'
import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx'
import { useToast } from '../../../shared/ui/Toast.jsx'
import { useAsync } from '../../../shared/hooks.js'

function Section({ title, status, actionLabel, nextStatus, empty }) {
  const { notify } = useToast()
  const { data, loading, error, reload } = useAsync(() => itemsApi.list({ status, limit: 50 }), [status])
  const [deleting, setDeleting] = useState(null)

  async function move(item) {
    try {
      await itemsApi.setStatus(item.id, nextStatus)
      notify(`"${item.title}" is now ${nextStatus}.`)
      reload()
    } catch (err) { notify(err.message, 'error') }
  }
  async function remove() {
    try {
      await itemsApi.remove(deleting.id)
      notify('Item deleted.')
      setDeleting(null)
      reload()
    } catch (err) { notify(err.message, 'error') }
  }

  return (
    <section className="ui-panel" aria-labelledby={`sec-${status}`}>
      <h2 id={`sec-${status}`}>{title}</h2>
      <ErrorNotice onRetry={reload}>{error}</ErrorNotice>
      {loading ? <Spinner /> : !error && (data.items.length === 0 ? <EmptyState>{empty}</EmptyState> : (
        <ul className="ui-list">
          {data.items.map((item) => (
            <li key={item.id} className="ui-list-row">
              <div>
                <Link to={`/items/${item.id}`} className="ui-card-link">{item.title}</Link>
                <p className="ui-help">{item.typeLabel} · {item.location} · {item.createdLabel}</p>
              </div>
              <div className="ui-actions">
                <StatusBadge status={item.status} label={item.status === 'pending' ? 'Pending review' : item.statusLabel} />
                <button type="button" className="ui-btn" onClick={() => move(item)}>{actionLabel}</button>
                {status === 'pending' && <button type="button" className="ui-btn ui-btn-danger" onClick={() => setDeleting(item)}>Delete</button>}
              </div>
            </li>
          ))}
        </ul>
      ))}
      {deleting && <ConfirmDialog title="Delete this report?" message={`"${deleting.title}" will be removed.`} confirmLabel="Delete" onConfirm={remove} onCancel={() => setDeleting(null)} />}
    </section>
  )
}

export function ItemReview() {
  return (
    <>
      <Section title="Waiting for review" status="pending" actionLabel="Verify" nextStatus="verified" empty="No reports are waiting." />
      <Section title="Claimed, waiting for hand-over" status="claimed" actionLabel="Mark returned" nextStatus="returned" empty="No claimed items to return." />
    </>
  )
}

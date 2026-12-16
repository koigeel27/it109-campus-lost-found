import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/index.js'
import { Modal } from '../../../shared/ui/Modal.jsx'
import { EmptyState, ErrorNotice, Spinner } from '../../../shared/ui/Feedback.jsx'
import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx'
import { claimsApi } from '../../claims/api/ClaimsApi.js'
import { useAsync, useDebounced } from '../../../shared/hooks.js'
import { itemsApi } from '../api/ItemsApi.js'
import { ItemCard } from '../components/ItemCard.jsx'
import { ItemEditorModal } from '../components/ItemEditorModal.jsx'
import { useItems } from '../hooks/useItems.js'
import './ItemsPage.css'

function PendingClaimsContent({ data, loading, error, reload }) {
  return (
    <>
      <ErrorNotice onRetry={reload}>{error}</ErrorNotice>
      {loading ? <Spinner label="Loading pending claims..." /> : !error && (
        data.claims.length === 0 ? <EmptyState>No pending claims.</EmptyState> : (
          <ul className="pending-claim-list">
            {data.claims.map((claim) => (
              <li key={claim.id}>
                <Link to={`/items/${claim.item_id}`} className="pending-claim-title">{claim.item_title || 'Item'}</Link>
                <p className="pending-claim-meta">{claim.claimant_name || 'Campus member'} · {claim.createdLabel}</p>
                <p className="pending-claim-message">{claim.message}</p>
              </li>
            ))}
          </ul>
        )
      )}
      <Link to="/admin/claims" className="pending-claims-link">Review all claims</Link>
    </>
  )
}

function PendingClaimsPanel() {
  const [open, setOpen] = useState(false)
  const { data, loading, error, reload } = useAsync(() => claimsApi.list({ scope: 'all', status: 'pending', limit: 5 }), [])

  return (
    <>
      <button
        type="button"
        className="ui-btn ui-btn-secondary pending-claims-trigger"
        aria-expanded={open}
        aria-controls="pending-claims-sheet"
        onClick={() => setOpen(true)}
      >
        Pending claims{data?.claims?.length ? ` (${data.claims.length})` : ''}
      </button>
      <aside className="ui-panel pending-claims-panel" aria-labelledby="pending-claims-desktop-title">
        <div className="pending-claims-heading">
          <div>
            <h2 id="pending-claims-desktop-title">Pending claims</h2>
            <p className="ui-help">Claims awaiting your review</p>
          </div>
          {data && <span className="pending-claims-count">{data.claims.length}</span>}
        </div>
        <PendingClaimsContent data={data} loading={loading} error={error} reload={reload} />
      </aside>
      {open && (
        <Modal
          id="pending-claims-sheet"
          title="Pending claims"
          titleId="pending-claims-sheet-title"
          onClose={() => setOpen(false)}
          className="pending-claims-sheet"
          backdropClassName="pending-claims-sheet-backdrop"
        >
          <div className="pending-claims-sheet-heading">
            <p className="ui-help">Claims awaiting your review</p>
            <button type="button" className="ui-btn ui-btn-secondary" data-autofocus onClick={() => setOpen(false)}>Close</button>
          </div>
          <PendingClaimsContent data={data} loading={loading} error={error} reload={reload} />
        </Modal>
      )}
    </>
  )
}

export function ItemsPage() {
  const { isAdmin } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [type, setType] = useState('all')
  const [mine, setMine] = useState(false)
  const [status, setStatus] = useState('all')
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const q = useDebounced(search.trim(), 300)

  const filters = {
    type: type === 'all' ? undefined : type,
    status: status === 'all' ? undefined : status,
    mine: mine || undefined,
    q: q || undefined,
  }
  const { items, total, loading, loadingMore, error, reload, loadMore, hasMore } = useItems(filters)
  const summary = useAsync(() => itemsApi.summary(), [])

  useEffect(() => {
    if (!location.state?.openCreateItem) return
    setCreating(true)
    navigate(location.pathname, { replace: true, state: null })
  }, [location.key, location.pathname, location.state, navigate])

  return (
    <>
      <section className="dash-hero" aria-labelledby="dash-title">
        <div className="dash-hero-copy">
          <h1 className="dash-title" id="dash-title">Campus Lost &amp; Found</h1>
          <p className="dash-hero-description">Report, find, and return campus items. Every report is checked by an admin before it goes public.</p>
        </div>
        <button type="button" className="dash-report-button" onClick={() => setCreating(true)}>Report an item</button>
      </section>

      <section className="ui-stats" aria-label="Campus summary">
        {[['Active items', 'total'], ['Lost', 'lost'], ['Found', 'found'], ['Returned', 'returned']].map(([label, key]) => (
          <div className="ui-stat" key={key}>
            <span className="ui-stat-value">{summary.data?.summary?.[key] ?? (summary.loading ? '…' : '–')}</span>
            <span className="ui-stat-label">{label}</span>
          </div>
        ))}
      </section>

      <div className={`dash-workspace${isAdmin ? ' dash-workspace-admin' : ''}`}>
        <section className="dash-feed" aria-labelledby="dash-feed-title">
          <div className="dash-toolbar ui-toolbar">
            <div className="dash-filters" role="group" aria-label="Filter item type">
              {['all', 'lost', 'found'].map((value) => (
                <button type="button" key={value} className={`dash-filter${type === value ? ' dash-filter-active' : ''}`} aria-pressed={type === value} onClick={() => setType(value)}>
                  {value === 'all' ? 'All' : value[0].toUpperCase() + value.slice(1)}
                </button>
              ))}
            </div>
            <label className="ui-inline">
              <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> My reports
            </label>
            {isAdmin && (
              <label className="ui-inline">
                Status
                <select value={status} onChange={(e) => setStatus(e.target.value)}>
                  {['all', 'pending', 'verified', 'claimed', 'returned'].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
            )}
            <label className="dash-search">
              <span className="dash-visually-hidden">Search items</span>
              <input type="search" value={search} maxLength={100} placeholder="Search title, location, or category" onChange={(e) => setSearch(e.target.value)} />
            </label>
          </div>

          <div className="dash-feed-heading">
            <h2 className="dash-section-title" id="dash-feed-title">Reported items</h2>
            {!loading && !error && <span aria-live="polite">{total} {total === 1 ? 'item' : 'items'}</span>}
          </div>

          <ErrorNotice onRetry={reload}>{error}</ErrorNotice>
          {loading ? (
            <Spinner label="Loading items..." />
          ) : (
            !error && (
              <>
                <div className={`dash-grid dash-items-cards${isAdmin ? ' dash-items-cards-admin' : ' dash-items-cards-member'}`}>
                  {items.map((item) => <ItemCard key={item.id} item={item} />)}
                </div>
                <div className={`ui-table-wrap dash-items-admin-table${isAdmin ? ' dash-items-admin-table-enabled' : ''}`}>
                  <table className="ui-table dash-items-table">
                    <caption className="dash-visually-hidden">Reported campus items</caption>
                    <thead>
                      <tr><th scope="col">Item</th><th scope="col">Category</th><th scope="col">Location</th><th scope="col">Reported</th><th scope="col">Status</th><th scope="col"><span className="dash-visually-hidden">Actions</span></th></tr>
                    </thead>
                    <tbody>
                      {items.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <div className="dash-table-item">
                              <div className="dash-table-thumbnail">
                                {item.photo_url ? <img src={item.photo_url} alt="" loading="lazy" /> : <span aria-hidden="true">—</span>}
                              </div>
                              <div className="dash-table-item-copy">
                                <Link to={`/items/${item.id}`} title={item.title}>{item.title}</Link>
                                <StatusBadge status={item.type} label={item.typeLabel} />
                              </div>
                            </div>
                          </td>
                          <td>{item.category}</td>
                          <td>{item.location}</td>
                          <td>{item.createdLabel}</td>
                          <td><StatusBadge status={item.status} label={item.status === 'pending' ? 'Pending review' : item.statusLabel} /></td>
                          <td className="dash-table-action"><Link className="dash-table-view" to={`/items/${item.id}`} aria-label={`View ${item.title}`}>View</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {items.length === 0 && <EmptyState>No items match your filters.</EmptyState>}
                {hasMore && (
                  <button type="button" className="dash-load-more" onClick={loadMore} disabled={loadingMore} aria-busy={loadingMore}>
                    {loadingMore && <span className="ui-btn-spinner" aria-hidden="true" />}
                    {loadingMore ? 'Loading...' : 'Load more'}
                  </button>
                )}
              </>
            )
          )}
        </section>
        {isAdmin && <PendingClaimsPanel />}
      </div>

      {creating && (
        <ItemEditorModal
          onClose={() => setCreating(false)}
          onSaved={(_item, opts) => {
            if (!opts?.keepOpen) setCreating(false)
            reload()
            summary.reload()
          }}
        />
      )}
    </>
  )
}

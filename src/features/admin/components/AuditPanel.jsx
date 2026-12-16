import { accountsApi } from '../../accounts/index.js'
import { claimsApi } from '../../claims/index.js'
import { itemsApi } from '../../items/index.js'
import { EmptyState, ErrorNotice, Spinner } from '../../../shared/ui/Feedback.jsx'
import { formatDateTime } from '../../../shared/utils/format.js'
import { useAsync } from '../../../shared/hooks.js'

// Each service keeps its own audit log. The browser merges them by time.
async function loadAll() {
  const sources = [['accounts', accountsApi], ['items', itemsApi], ['claims', claimsApi]]
  const lists = await Promise.all(sources.map(async ([service, api]) => (await api.audit()).map((e) => ({ ...e, service }))))
  return lists.flat().sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
}

export function AuditPanel() {
  const { data, loading, error, reload } = useAsync(loadAll, [])
  return (
    <section className="ui-panel" aria-labelledby="audit-h">
      <h2 id="audit-h">Audit log</h2>
      <p className="ui-help">Admin actions from all three services, newest first. Only ids and statuses are stored.</p>
      <div className="ui-actions"><button type="button" className="ui-btn ui-btn-secondary" onClick={reload}>Refresh</button></div>
      <ErrorNotice onRetry={reload}>{error}</ErrorNotice>
      {loading ? <Spinner /> : !error && (data.length === 0 ? <EmptyState>No admin actions recorded yet.</EmptyState> : (
        <>
          <div className="ui-table-wrap responsive-table-desktop">
            <table className="ui-table">
              <caption className="dash-visually-hidden">Admin actions</caption>
              <thead><tr><th scope="col">When</th><th scope="col">Service</th><th scope="col">Action</th><th scope="col">Target</th><th scope="col">Details</th></tr></thead>
              <tbody>
                {data.map((e) => (
                  <tr key={`${e.service}-${e.id}`}>
                    <td>{formatDateTime(e.created_at)}</td>
                    <td>{e.service}</td>
                    <td>{e.action}</td>
                    <td><code>{String(e.target_id ?? '').slice(0, 8)}</code></td>
                    <td><code>{Object.entries(e.meta ?? {}).map(([k, v]) => `${k}=${v}`).join(' ')}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="responsive-card-list">
            {data.map((e) => (
              <article key={`${e.service}-${e.id}`} className="responsive-data-card">
                <div className="responsive-card-heading">
                  <h3>{e.action}</h3>
                  <span className="responsive-service">{e.service}</span>
                </div>
                <dl className="responsive-data-facts">
                  <div><dt>When</dt><dd>{formatDateTime(e.created_at)}</dd></div>
                  <div><dt>Target</dt><dd><code>{String(e.target_id ?? '').slice(0, 8)}</code></dd></div>
                  <div className="responsive-details"><dt>Details</dt><dd><code>{Object.entries(e.meta ?? {}).map(([k, v]) => `${k}=${v}`).join(' ') || '—'}</code></dd></div>
                </dl>
              </article>
            ))}
          </div>
        </>
      ))}
    </section>
  )
}

import { useState } from 'react'
import { accountsApi } from '../../accounts/index.js'
import { useAuth } from '../../auth/index.js'
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog.jsx'
import { Badge, EmptyState, ErrorNotice, Spinner } from '../../../shared/ui/Feedback.jsx'
import { useToast } from '../../../shared/ui/Toast.jsx'
import { useAsync, useDebounced } from '../../../shared/hooks.js'

export function UserManager() {
  const { user } = useAuth()
  const { notify } = useToast()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const { data, loading, error, reload } = useAsync(() => accountsApi.listProfiles({ q, limit: 50 }), [q])
  const [deleting, setDeleting] = useState(null)

  async function setRole(profile, role) {
    try {
      await accountsApi.changeRole(profile.id, role)
      notify(`${profile.displayName} is now ${role}. They must log in again for it to apply.`)
      reload()
    } catch (err) { notify(err.message, 'error') }
  }
  async function remove() {
    try {
      await accountsApi.deleteProfile(deleting.id)
      notify('Account deleted.')
      setDeleting(null)
      reload()
    } catch (err) { notify(err.message, 'error') }
  }

  return (
    <section className="ui-panel" aria-labelledby="users-h">
      <h2 id="users-h">Users</h2>
      <label>
        Search name or email
        <input type="search" value={search} maxLength={100} onChange={(e) => setSearch(e.target.value)} />
      </label>
      <ErrorNotice onRetry={reload}>{error}</ErrorNotice>
      {loading ? <Spinner /> : !error && (data.length === 0 ? <EmptyState>No users found.</EmptyState> : (
        <>
          <div className="ui-table-wrap responsive-table-desktop">
            <table className="ui-table">
              <caption className="dash-visually-hidden">Users and roles</caption>
              <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th><th className="actions-column" scope="col">Actions</th></tr></thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.id}>
                    <td>{p.displayName}</td>
                    <td>{p.email}</td>
                    <td><Badge tone={p.isAdmin ? 'accent' : 'neutral'}>{p.isAdmin ? 'Admin' : 'Member'}</Badge></td>
                    <td className="actions-column">
                      {p.id === user.id ? <span className="ui-help">This is you</span> : (
                        <div className="ui-actions">
                          <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setRole(p, p.isAdmin ? 'member' : 'admin')}>{p.isAdmin ? 'Make member' : 'Make admin'}</button>
                          <button type="button" className="ui-btn ui-btn-danger" onClick={() => setDeleting(p)}>Delete</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="responsive-card-list">
            {data.map((p) => (
              <article key={p.id} className="responsive-data-card">
                <div className="responsive-card-heading">
                  <div>
                    <h3>{p.displayName}</h3>
                    <p className="ui-help">{p.email}</p>
                  </div>
                  <Badge tone={p.isAdmin ? 'accent' : 'neutral'}>{p.isAdmin ? 'Admin' : 'Member'}</Badge>
                </div>
                {p.id === user.id ? <p className="ui-help">This is you</p> : (
                  <div className="ui-actions">
                    <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setRole(p, p.isAdmin ? 'member' : 'admin')}>{p.isAdmin ? 'Make member' : 'Make admin'}</button>
                    <button type="button" className="ui-btn ui-btn-danger" onClick={() => setDeleting(p)}>Delete</button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      ))}
      {deleting && <ConfirmDialog title="Delete this account?" message={`${deleting.displayName} and their data will be removed.`} confirmLabel="Delete account" onConfirm={remove} onCancel={() => setDeleting(null)} />}
    </section>
  )
}

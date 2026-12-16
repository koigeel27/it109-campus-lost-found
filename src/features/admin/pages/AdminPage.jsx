import { NavLink, Outlet } from 'react-router-dom'

const ADMIN_LINKS = [
  ['items', 'Items Management'],
  ['claims', 'Claims Management'],
  ['users', 'User Management'],
  ['audit', 'Audit Logs'],
  ['integrations', 'Integrations'],
  ['status', 'System Status'],
]

export function AdminPage() {
  return (
    <div className="admin-area">
      <h1 className="ui-page-title">Administrator</h1>
      <nav className="admin-subnav" aria-label="Administrator navigation">
        {ADMIN_LINKS.map(([path, label]) => (
          <NavLink key={path} to={`/admin/${path}`} className={({ isActive }) => `admin-subnav-link${isActive ? ' admin-subnav-link-active' : ''}`}>{label}</NavLink>
        ))}
      </nav>
      <section id="admin-panel" className="admin-panel" aria-label="Administrator content"><Outlet /></section>
    </div>
  )
}

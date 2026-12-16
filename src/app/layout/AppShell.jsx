import { useCallback, useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { authApi, useAuth } from '../../features/auth/index.js'
import { Icon } from '../../shared/ui/Icon.jsx'
import './AppShell.css'

const ADMIN_LINKS = [
  ['/admin/items', 'Items Management', 'items'],
  ['/admin/claims', 'Claims Management', 'claims'],
  ['/admin/users', 'User Management', 'users'],
  ['/admin/audit', 'Audit Logs', 'audit'],
  ['/admin/integrations', 'Integrations', 'integrations'],
  ['/admin/status', 'System Status', 'status'],
]

const PAGE_TITLES = [
  ['/dashboard', 'Dashboard'],
  ['/claims', 'Claims'],
  ['/profile', 'Profile'],
  ['/admin/items', 'Items Management'],
  ['/admin/claims', 'Claims Management'],
  ['/admin/users', 'User Management'],
  ['/admin/audit', 'Audit Logs'],
  ['/admin/integrations', 'Integrations'],
  ['/admin/status', 'System Status'],
]

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function getPageTitle(pathname) {
  if (pathname.startsWith('/items/')) return 'Item details'
  return PAGE_TITLES.find(([path]) => pathname === path)?.[1] ?? 'Campus Lost & Found'
}

function NavigationLink({ to, label, icon, end = false, onNavigate }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => `shell-nav-link${isActive ? ' shell-nav-link-active' : ''}`}
      aria-label={label}
      title={label}
      data-tooltip={label}
      onClick={onNavigate}
    >
      <Icon name={icon} />
      <span className="shell-nav-label">{label}</span>
    </NavLink>
  )
}

function TopNavigation({ pathname, onReport }) {
  return (
    <nav className="topbar-navigation" aria-label="Main">
      <NavLink to="/dashboard" end className={({ isActive }) => `topbar-nav-link${isActive || pathname.startsWith('/items/') ? ' topbar-nav-link-active' : ''}`}>Browse</NavLink>
      <NavLink to="/claims" className={({ isActive }) => `topbar-nav-link${isActive ? ' topbar-nav-link-active' : ''}`}>Claims</NavLink>
      <NavLink to="/profile" className={({ isActive }) => `topbar-nav-link${isActive ? ' topbar-nav-link-active' : ''}`}>Profile</NavLink>
      <button type="button" className="topbar-report-button" onClick={onReport}>Report item</button>
    </nav>
  )
}

function MobileTabs({ isAdmin, pathname, navigationOpen, onReport, onMore, moreButtonRef }) {
  if (isAdmin) {
    const moreActive = pathname.startsWith('/admin/') && !['/admin/items', '/admin/claims'].includes(pathname)
    return (
      <nav className="mobile-tabbar" aria-label="Main">
        <NavLink to="/dashboard" className={({ isActive }) => `mobile-tab-link${isActive ? ' mobile-tab-link-active' : ''}`}>
          <Icon name="home" /><span>Dashboard</span>
        </NavLink>
        <NavLink to="/admin/items" className={({ isActive }) => `mobile-tab-link${isActive ? ' mobile-tab-link-active' : ''}`}>
          <Icon name="items" /><span>Items</span>
        </NavLink>
        <NavLink to="/admin/claims" className={({ isActive }) => `mobile-tab-link${isActive ? ' mobile-tab-link-active' : ''}`}>
          <Icon name="claims" /><span>Claims</span>
        </NavLink>
        <button
          ref={moreButtonRef}
          type="button"
          className={`mobile-tab-link${moreActive ? ' mobile-tab-link-active' : ''}`}
          aria-expanded={navigationOpen}
          aria-current={moreActive ? 'page' : undefined}
          aria-controls="main-navigation"
          aria-label="More administration options"
          onClick={onMore}
        >
          <Icon name="menu" /><span>More</span>
        </button>
      </nav>
    )
  }

  return (
    <nav className="mobile-tabbar" aria-label="Main">
      <NavLink to="/dashboard" className={({ isActive }) => `mobile-tab-link${isActive || pathname.startsWith('/items/') ? ' mobile-tab-link-active' : ''}`}>
        <Icon name="home" /><span>Browse</span>
      </NavLink>
      <button type="button" className="mobile-tab-link" aria-label="Report item" onClick={onReport}>
        <Icon name="add" /><span>Report</span>
      </button>
      <NavLink to="/claims" className={({ isActive }) => `mobile-tab-link${isActive ? ' mobile-tab-link-active' : ''}`}>
        <Icon name="claims" /><span>Claims</span>
      </NavLink>
      <NavLink to="/profile" className={({ isActive }) => `mobile-tab-link${isActive ? ' mobile-tab-link-active' : ''}`}>
        <Icon name="profile" /><span>Profile</span>
      </NavLink>
    </nav>
  )
}

export function AppShell() {
  const { user, isAdmin } = useAuth()
  const [navigationOpen, setNavigationOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const moreButtonRef = useRef(null)
  const navigationRef = useRef(null)
  const displayName = user?.user_metadata?.full_name || user?.email || 'Account'
  const pageTitle = getPageTitle(location.pathname)

  const closeNavigation = useCallback((restoreFocus = false) => {
    setNavigationOpen(false)
    if (restoreFocus) moreButtonRef.current?.focus()
  }, [])

  useEffect(() => {
    closeNavigation()
  }, [location.pathname, closeNavigation])

  useEffect(() => {
    if (!navigationOpen) return undefined

    const navigation = navigationRef.current
    const focusable = () => [...(navigation?.querySelectorAll(FOCUSABLE) ?? [])]
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    focusable()[0]?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeNavigation(true)
        return
      }

      if (event.key !== 'Tab') return
      const nodes = focusable()
      if (!nodes.length) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [navigationOpen, closeNavigation])

  const onNavigate = () => closeNavigation(true)
  const openReport = () => navigate('/dashboard', { state: { openCreateItem: true } })

  return (
    <div className={`app-shell${isAdmin ? ' app-shell-admin' : ' app-shell-member'}`}>
      <a className="skip-link" href="#main">Skip to content</a>

      <aside
        ref={navigationRef}
        className={`app-sidebar${navigationOpen ? ' app-sidebar-open' : ''}`}
        role={navigationOpen && isAdmin ? 'dialog' : undefined}
        aria-modal={navigationOpen ? 'true' : undefined}
        aria-label={navigationOpen ? 'Main navigation' : undefined}
      >
        <div className="sidebar-brand">
          <span className="sidebar-logo" aria-hidden="true">F</span>
          <span className="sidebar-brand-name">FindIT</span>
          <button type="button" className="sidebar-close" aria-label="Close navigation" onClick={() => closeNavigation(true)}>
            <Icon name="close" />
          </button>
        </div>

        <nav id="main-navigation" className="shell-navigation" aria-label="Main">
          <NavigationLink to="/dashboard" label={isAdmin ? 'Dashboard' : 'Browse'} icon="home" end onNavigate={onNavigate} />
          {!isAdmin && (
            <button type="button" className="shell-nav-link shell-nav-action" aria-label="Report item" title="Report item" data-tooltip="Report item" onClick={openReport}>
              <Icon name="add" />
              <span className="shell-nav-label">Report item</span>
            </button>
          )}
          <NavigationLink to="/claims" label="Claims" icon="claims" onNavigate={onNavigate} />
          <NavigationLink to="/profile" label="Profile" icon="profile" onNavigate={onNavigate} />
          {isAdmin && (
            <div className="admin-navigation">
              <span className="admin-navigation-label">Administration</span>
              {ADMIN_LINKS.map(([path, label, icon]) => (
                <NavigationLink key={path} to={path} label={label} icon={icon} onNavigate={onNavigate} />
              ))}
            </div>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <span className="shell-avatar" aria-hidden="true">{displayName.charAt(0).toUpperCase()}</span>
            <span className="sidebar-user-name">{displayName}</span>
          </div>
          <button type="button" className="shell-sign-out" onClick={() => authApi.signOut()}>
            <Icon name="logout" />
            <span className="shell-nav-label">Log out</span>
          </button>
        </div>
      </aside>

      {navigationOpen && (
        <button type="button" className="sidebar-scrim" aria-label="Dismiss navigation overlay" onClick={() => closeNavigation(true)} />
      )}

      <div className="app-main">
        <header className="app-topbar">
          {!isAdmin && (
            <NavLink to="/dashboard" className="topbar-brand" aria-label="FindIT home">
              <span className="sidebar-logo" aria-hidden="true">F</span>
              <span>FindIT</span>
            </NavLink>
          )}
          <div className="topbar-heading">
            <p className="topbar-page-title">{pageTitle}</p>
            <p className="topbar-subtitle">Campus Lost &amp; Found</p>
          </div>
          {!isAdmin && <TopNavigation pathname={location.pathname} onReport={openReport} />}
          <div className="topbar-account">
            <span className="shell-avatar" aria-hidden="true">{displayName.charAt(0).toUpperCase()}</span>
            <span className="topbar-account-name">{displayName}</span>
            <button type="button" className="shell-sign-out" aria-label="Log out" onClick={() => authApi.signOut()}>
              <Icon name="logout" />
              <span>Log out</span>
            </button>
          </div>
        </header>

        <main id="main" className="app-content dash-page" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      <MobileTabs
        isAdmin={isAdmin}
        pathname={location.pathname}
        navigationOpen={navigationOpen}
        onReport={openReport}
        onMore={() => setNavigationOpen((open) => !open)}
        moreButtonRef={moreButtonRef}
      />
    </div>
  )
}

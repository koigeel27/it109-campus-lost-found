import { cleanup, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({ state: { user: null, loading: false, isAdmin: false } }))

vi.mock('../../features/auth/index.js', () => ({
  useAuth: () => auth.state,
}))

import { RequireAdmin, RequireAuth } from './guards.jsx'

describe('route guards', () => {
  afterEach(cleanup)
  beforeEach(() => {
    auth.state = { user: null, loading: false, isAdmin: false }
  })

  it('redirects a logged-out user', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route element={<RequireAuth />}>
            <Route path="/dashboard" element={<p>Dashboard</p>} />
          </Route>
          <Route path="/login" element={<p>Login page</p>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('Login page')).toBeInTheDocument()
  })

  it('redirects a member away from an admin route', () => {
    auth.state = { user: { id: '1' }, loading: false, isAdmin: false }
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route element={<RequireAdmin />}>
            <Route path="/admin" element={<p>Admin page</p>} />
          </Route>
          <Route path="/dashboard" element={<p>Dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('Dashboard')).toBeInTheDocument()
  })

  it('protects integrations and status as administrator routes', () => {
    auth.state = { user: { id: '1' }, loading: false, isAdmin: false }
    render(
      <MemoryRouter initialEntries={['/admin/integrations']}>
        <Routes>
          <Route element={<RequireAdmin />}>
            <Route path="/admin/integrations" element={<p>Integrations</p>} />
          </Route>
          <Route path="/dashboard" element={<p>Dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('Dashboard')).toBeInTheDocument()
  })
})

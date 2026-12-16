import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const authMock = vi.hoisted(() => ({ state: null }))

vi.mock('../../features/auth/index.js', () => ({
  authApi: { signOut: vi.fn() },
  useAuth: () => authMock.state,
}))

import { AppShell } from './AppShell.jsx'

function DashboardProbe() {
  const location = useLocation()
  return <h1>{location.state?.openCreateItem ? 'Report item requested' : 'Dashboard content'}</h1>
}

function renderShell({ admin = false } = {}) {
  authMock.state = {
    user: { email: 'member@example.edu' },
    isAdmin: admin,
  }

  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<DashboardProbe />} />
          <Route path="/claims" element={<h1>Claims content</h1>} />
          <Route path="/admin/items" element={<h1>Admin items content</h1>} />
          <Route path="/admin/claims" element={<h1>Admin claims content</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('AppShell responsive navigation', () => {
  afterEach(cleanup)

  beforeEach(() => {
    authMock.state = null
  })

  it('shows member tabs and routes the report action to the existing create flow', () => {
    const { container } = renderShell()
    const tabs = within(container.querySelector('.mobile-tabbar'))

    expect(tabs.getByRole('link', { name: 'Browse' })).toBeInTheDocument()
    expect(tabs.getByRole('link', { name: 'Claims' })).toBeInTheDocument()
    expect(tabs.getByRole('link', { name: 'Profile' })).toBeInTheDocument()
    fireEvent.click(tabs.getByRole('button', { name: 'Report item' }))

    expect(screen.getByRole('heading', { name: 'Report item requested' })).toBeInTheDocument()
  })

  it('opens the admin More drawer, traps focus, and restores focus on Escape', () => {
    const { container } = renderShell({ admin: true })
    const tabs = within(container.querySelector('.mobile-tabbar'))
    const moreButton = tabs.getByRole('button', { name: 'More administration options' })

    fireEvent.click(moreButton)

    const drawer = screen.getByRole('dialog', { name: 'Main navigation' })
    expect(moreButton).toHaveAttribute('aria-expanded', 'true')
    expect(within(drawer).getByRole('link', { name: 'User Management' })).toBeInTheDocument()
    const closeButton = within(drawer).getByRole('button', { name: 'Close navigation' })
    expect(closeButton).toHaveFocus()

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(within(drawer).getByRole('button', { name: 'Log out' })).toHaveFocus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(closeButton).toHaveFocus()

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(moreButton).toHaveAttribute('aria-expanded', 'false')
    expect(moreButton).toHaveFocus()
  })
})

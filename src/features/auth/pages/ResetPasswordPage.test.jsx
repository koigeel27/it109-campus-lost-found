import { cleanup, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'

const supabaseMock = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
}))

vi.mock('../../../lib/supabase.js', () => ({
  supabase: { auth: supabaseMock },
}))

import { ResetPasswordPage } from './ResetPasswordPage.jsx'

describe('ResetPasswordPage', () => {
  afterEach(cleanup)

  it('handles an invalid or expired recovery session gracefully', async () => {
    supabaseMock.getSession.mockResolvedValue({ data: { session: { user: { id: 'ordinary-session' } } }, error: null })
    supabaseMock.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
    render(<MemoryRouter><ResetPasswordPage /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText(/invalid or has expired/i)).toBeInTheDocument(), { timeout: 1500 })
  })

  it('allows reset only after the Supabase PASSWORD_RECOVERY event', async () => {
    let callback
    supabaseMock.onAuthStateChange.mockImplementation((handler) => {
      callback = handler
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    render(<MemoryRouter><ResetPasswordPage /></MemoryRouter>)
    expect(screen.queryByRole('button', { name: 'Update password' })).not.toBeInTheDocument()
    callback('PASSWORD_RECOVERY', { user: { id: 'recovery-user' } })
    expect(await screen.findByRole('button', { name: 'Update password' })).toBeInTheDocument()
  })
})

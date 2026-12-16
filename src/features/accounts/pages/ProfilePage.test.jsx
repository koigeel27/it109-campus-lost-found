import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  me: vi.fn(),
  updateMe: vi.fn(),
  updatePassword: vi.fn(),
  notify: vi.fn(),
}))

vi.mock('../api/AccountsApi.js', () => ({
  accountsApi: {
    me: mocks.me,
    updateMe: mocks.updateMe,
    deleteMe: vi.fn(),
  },
}))

vi.mock('../../auth/index.js', () => ({
  authApi: { updatePassword: mocks.updatePassword, signOut: vi.fn() },
}))

vi.mock('../../../shared/ui/Toast.jsx', () => ({
  useToast: () => ({ notify: mocks.notify }),
}))

import { ProfilePage } from './ProfilePage.jsx'

describe('ProfilePage', () => {
  afterEach(cleanup)

  beforeEach(() => {
    mocks.me.mockReset().mockResolvedValue({
      full_name: 'Campus Member',
      notify_claim_email: true,
      email: 'member@example.edu',
      isAdmin: false,
      joinedLabel: 'Today',
    })
    mocks.updateMe.mockReset().mockResolvedValue({})
    mocks.updatePassword.mockReset().mockResolvedValue(undefined)
    mocks.notify.mockReset()
  })

  it('updates the password from the profile form', async () => {
    render(<ProfilePage />)

    await screen.findByText('member@example.edu')
    fireEvent.change(screen.getByLabelText(/^New password/), { target: { value: 'Strong!Pass12' } })
    fireEvent.change(screen.getByLabelText(/^Confirm new password/), { target: { value: 'Strong!Pass12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }))

    await waitFor(() => expect(mocks.updatePassword).toHaveBeenCalledWith('Strong!Pass12'))
    expect(await screen.findByText('Password updated successfully.')).toBeInTheDocument()
  })
})

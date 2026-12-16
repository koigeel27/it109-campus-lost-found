import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const accountsMock = vi.hoisted(() => ({ testEmail: vi.fn() }))
vi.mock('../../accounts/index.js', () => ({ accountsApi: accountsMock }))

import { EmailPanel } from './EmailPanel.jsx'

describe('EmailPanel', () => {
  afterEach(() => cleanup())
  beforeEach(() => accountsMock.testEmail.mockReset())

  async function runPanel() {
    render(<EmailPanel />)
    fireEvent.click(screen.getByRole('button', { name: 'Send test email to me' }))
    await waitFor(() => expect(accountsMock.testEmail).toHaveBeenCalledOnce())
    await waitFor(() => expect(screen.getByRole('list')).not.toHaveTextContent('Nothing run yet.'))
  }

  it('identifies dry-run without claiming Resend accepted or sent an email', async () => {
    accountsMock.testEmail.mockResolvedValue({ sent: false, dry_run: true, provider_id: 'dry-run' })

    await runPanel()

    expect(screen.getByText('DRY RUN')).toBeInTheDocument()
    expect(await screen.findByText(/Dry-run mode: no email was sent/)).toBeInTheDocument()
    expect(screen.getByText(/Resend was not contacted/)).toBeInTheDocument()
    expect(screen.queryByText(/Resend accepted/)).not.toBeInTheDocument()
    expect(screen.queryByText(/\(id dry-run/)).not.toBeInTheDocument()
  })

  it('shows provider acceptance only for a sent result', async () => {
    accountsMock.testEmail.mockResolvedValue({ sent: true, provider: 'resend', provider_id: 're_123456789' })

    await runPanel()

    expect(screen.getByText('PASS')).toBeInTheDocument()
    expect(await screen.findByText(/Resend accepted the message/)).toBeInTheDocument()
    expect(await screen.findByText(/\(id re_12345…\)/)).toBeInTheDocument()
  })

  it('does not imply success when the response is missing or unexpected', async () => {
    accountsMock.testEmail.mockResolvedValue({ provider_id: 'unexpected-id' })

    await runPanel()

    expect(screen.getByText('UNKNOWN')).toBeInTheDocument()
    expect(await screen.findByText(/Email delivery status could not be confirmed/)).toBeInTheDocument()
    expect(screen.queryByText(/Resend accepted/)).not.toBeInTheDocument()
    expect(screen.queryByText(/unexpected-id/)).not.toBeInTheDocument()
  })

})

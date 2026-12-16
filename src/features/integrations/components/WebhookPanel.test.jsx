import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const claimsMock = vi.hoisted(() => ({ webhookTest: vi.fn() }))
const integrationsMock = vi.hoisted(() => ({ webhookWithoutSignature: vi.fn() }))
vi.mock('../../claims/index.js', () => ({ claimsApi: claimsMock }))
vi.mock('../api/IntegrationsApi.js', () => ({ integrationsApi: integrationsMock }))

import { WebhookPanel } from './WebhookPanel.jsx'

describe('WebhookPanel notification outcomes', () => {
  afterEach(() => cleanup())
  beforeEach(() => {
    claimsMock.webhookTest.mockReset()
    integrationsMock.webhookWithoutSignature.mockReset()
  })

  async function runSignedTest(webhook) {
    claimsMock.webhookTest.mockResolvedValue({ webhook })
    render(<WebhookPanel />)
    fireEvent.click(screen.getByRole('button', { name: 'Send signed test event' }))
    await waitFor(() => expect(claimsMock.webhookTest).toHaveBeenCalledOnce())
    await waitFor(() => expect(screen.getByRole('list')).not.toHaveTextContent('Nothing run yet.'))
    return screen.getByRole('listitem')
  }

  it('distinguishes dry-run from an accepted email', async () => {
    const result = await runSignedTest({ status: 'dry_run' })

    expect(result).toHaveTextContent('DRY RUN')
    expect(result).toHaveTextContent('Dry-run mode: no email was sent.')
    expect(result).toHaveTextContent('dry_run')
    expect(result).not.toHaveTextContent('Resend accepted')
  })

  it.each([
    ['sent', 'SENT', 'Resend accepted the notification.'],
    ['skipped', 'SKIPPED', 'Email notification skipped.'],
    ['failed', 'FAIL', 'Email notification failed.'],
  ])('reports %s distinctly', async (status, badge, label) => {
    const result = await runSignedTest({ status })
    expect(result).toHaveTextContent(badge)
    expect(result).toHaveTextContent(label)
  })

  it('handles an unexpected status without implying success', async () => {
    const result = await runSignedTest({ status: 'unknown' })

    expect(result).toHaveTextContent('UNKNOWN')
    expect(result).toHaveTextContent('Email notification status could not be confirmed.')
    expect(result).toHaveTextContent('unknown')
    expect(result).not.toHaveTextContent('Resend accepted')
  })

  it('handles a missing status without implying success', async () => {
    const result = await runSignedTest({})

    expect(result).toHaveTextContent('UNKNOWN')
    expect(result).toHaveTextContent('Email notification status could not be confirmed.')
    expect(result).not.toHaveTextContent('undefined')
  })

  it('shows an error and re-enables controls when the unsigned check rejects', async () => {
    integrationsMock.webhookWithoutSignature.mockRejectedValue(new Error('Network unavailable'))
    render(<WebhookPanel />)

    const button = screen.getByRole('button', { name: 'Call without signature' })
    fireEvent.click(button)

    expect(await screen.findByText('Unsigned webhook check failed.')).toBeInTheDocument()
    expect(screen.getByText('Network unavailable')).toBeInTheDocument()
    expect(button).toBeEnabled()
  })
})

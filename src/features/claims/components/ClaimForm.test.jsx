import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const claimsMock = vi.hoisted(() => ({ create: vi.fn() }))
const toastMock = vi.hoisted(() => ({ notify: vi.fn() }))
vi.mock('../api/ClaimsApi.js', () => ({ claimsApi: claimsMock }))
vi.mock('../../../shared/ui/Toast.jsx', () => ({ useToast: () => toastMock }))

import { ClaimForm } from './ClaimForm.jsx'

describe('ClaimForm notification outcome', () => {
  afterEach(() => cleanup())
  beforeEach(() => {
    claimsMock.create.mockReset()
    toastMock.notify.mockReset()
  })

  async function submit(notification) {
    claimsMock.create.mockResolvedValue({ notification })
    render(<ClaimForm item={{ id: 'item-1' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Claim this item' }))
    fireEvent.change(screen.getByLabelText(/^Your message/), { target: { value: 'A identifying detail' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit claim' }))
    await waitFor(() => expect(toastMock.notify).toHaveBeenCalledOnce())
  }

  it('clearly reports dry-run as no email sent', async () => {
    await submit({ status: 'dry_run' })

    expect(toastMock.notify).toHaveBeenCalledWith(
      'Claim sent. Dry-run mode is enabled; no email was sent.',
    )
  })

  it('reports an unknown notification status safely', async () => {
    await submit({ status: 'unexpected' })

    expect(toastMock.notify).toHaveBeenCalledWith(
      'Claim sent. The email notification status could not be confirmed.',
    )
  })
})

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../shared/hooks.js', () => ({
  useAsync: () => ({ data: { claims: [] }, loading: false, error: null, reload: vi.fn() }),
}))

vi.mock('../../../shared/ui/Toast.jsx', () => ({
  useToast: () => ({ notify: vi.fn() }),
}))

vi.mock('../api/ClaimsApi.js', () => ({ claimsApi: {} }))

import { ClaimsPage } from './ClaimsPage.jsx'

describe('ClaimsPage tabs', () => {
  afterEach(cleanup)

  it('supports arrow-key navigation with roving focus', () => {
    render(<ClaimsPage />)

    const myClaims = screen.getByRole('tab', { name: 'My claims' })
    myClaims.focus()
    fireEvent.keyDown(myClaims, { key: 'ArrowRight' })

    const onMyItems = screen.getByRole('tab', { name: 'On my items' })
    expect(onMyItems).toHaveAttribute('aria-selected', 'true')
    expect(onMyItems).toHaveFocus()
    expect(myClaims).toHaveAttribute('tabindex', '-1')
  })
})

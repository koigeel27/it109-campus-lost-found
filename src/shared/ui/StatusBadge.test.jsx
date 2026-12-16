import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { describe, expect, it } from 'vitest'
import { StatusBadge } from './StatusBadge.jsx'

describe('StatusBadge', () => {
  it.each([
    ['lost', 'Lost', 'status-badge--lost'],
    ['found', 'Found', 'status-badge--found'],
    ['pending', 'Pending', 'status-badge--pending'],
    ['returned', 'Returned', 'status-badge--returned'],
    ['approved', 'Approved', 'status-badge--found'],
    ['rejected', 'Rejected', 'status-badge--lost'],
  ])('renders %s with a text label and status icon', (status, label, tone) => {
    const { container } = render(<StatusBadge status={status} />)

    expect(screen.getByText(label)).toBeInTheDocument()
    expect(container.querySelector(`.${tone}`)).toBeInTheDocument()
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })
})

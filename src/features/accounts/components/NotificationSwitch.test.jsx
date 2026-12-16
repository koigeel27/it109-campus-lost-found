import { fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { describe, expect, it, vi } from 'vitest'
import { NotificationSwitch } from './NotificationSwitch.jsx'

describe('NotificationSwitch', () => {
  it('has switch semantics and toggles with Space', () => {
    const onChange = vi.fn()
    render(<NotificationSwitch checked={false} onChange={onChange} />)
    const switchControl = screen.getByRole('switch')
    expect(switchControl).toHaveAttribute('aria-checked', 'false')
    fireEvent.keyDown(switchControl, { key: ' ', code: 'Space' })
    expect(onChange).toHaveBeenCalledWith(true)
  })
})

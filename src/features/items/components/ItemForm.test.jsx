import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ItemForm } from './ItemForm.jsx'

describe('ItemForm mobile steps', () => {
  const media = {
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }
  const onSubmit = vi.fn()

  beforeEach(() => {
    media.matches = true
    onSubmit.mockReset()
    vi.stubGlobal('matchMedia', vi.fn(() => media))
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('validates each step and submits the existing item fields from the final step', () => {
    render(<ItemForm busy={false} onSubmit={onSubmit} onCancel={vi.fn()} />)

    expect(screen.getByText('Step 1 of 3 · Details')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText('Step 1 of 3 · Details')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Blue backpack' } })
    fireEvent.change(screen.getByLabelText(/^Category/), { target: { value: 'Bags' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText('Step 2 of 3 · Location')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/^Location/), { target: { value: 'Library' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText('Step 3 of 3 · Photo')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledWith({
      fields: { title: 'Blue backpack', type: 'lost', category: 'Bags', location: 'Library', description: '' },
      photoFile: null,
      removePhoto: false,
    })
  })
})

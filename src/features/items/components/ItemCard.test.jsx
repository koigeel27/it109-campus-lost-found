import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { Item } from '../types.js'
import { ItemCard } from './ItemCard.jsx'
import { validatePhotoFile } from './PhotoField.jsx'

const make = (over) => Item.from({ id: '1', owner_id: 'o', title: 'Bottle', type: 'lost', category: 'c', location: 'Library', status: 'verified', created_at: '2026-01-02T00:00:00Z', photo_url: null, ...over })

describe('ItemCard', () => {
  it('renders markup-like text as plain text', () => {
    render(<MemoryRouter><ItemCard item={make({ title: '<script>alert(1)</script>' })} /></MemoryRouter>)
    expect(screen.getByText('<script>alert(1)</script>')).toBeInTheDocument()
    expect(document.querySelector('script')).toBeNull()
  })
  it('gives a photo alt text built from the title', () => {
    render(<MemoryRouter><ItemCard item={make({ photo_url: 'https://x.test/p.png' })} /></MemoryRouter>)
    expect(screen.getByAltText('Photo of Bottle')).toHaveAttribute('loading', 'lazy')
  })
})

describe('validatePhotoFile', () => {
  it('accepts a small PNG', () => expect(validatePhotoFile({ type: 'image/png', size: 1000 })).toBe(''))
  it('rejects SVG and executables', () => {
    expect(validatePhotoFile({ type: 'image/svg+xml', size: 10 })).not.toBe('')
    expect(validatePhotoFile({ type: 'application/x-msdownload', size: 10 })).not.toBe('')
  })
  it('rejects files over 2 MB', () => expect(validatePhotoFile({ type: 'image/png', size: 2 * 1024 * 1024 + 1 })).toContain('2 MB'))
})

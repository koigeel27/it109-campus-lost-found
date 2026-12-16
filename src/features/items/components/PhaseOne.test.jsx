import { fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { describe, expect, it, vi } from 'vitest'
import { ItemForm } from './ItemForm.jsx'
import { PhotoField } from './PhotoField.jsx'

describe('PhotoField', () => {
  it('rejects an oversized photo', () => {
    render(<PhotoField file={null} removed={false} onFileChange={vi.fn()} onRemove={vi.fn()} />)
    const input = screen.getByLabelText('Photo (optional)')
    const large = new File([new Uint8Array(3 * 1024 * 1024)], 'large.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [large] } })
    expect(screen.getByRole('alert')).toHaveTextContent('2 MB')
  })

  it('rejects an SVG', () => {
    const onFileChange = vi.fn()
    render(<PhotoField file={null} removed={false} onFileChange={onFileChange} onRemove={vi.fn()} />)
    const input = screen.getByLabelText('Photo (optional)')
    fireEvent.change(input, { target: { files: [new File(['svg'], 'photo.svg', { type: 'image/svg+xml' })] } })
    expect(screen.getByRole('alert')).toHaveTextContent('JPEG, PNG or WebP')
  })

  it('accepts a small PNG', () => {
    render(<PhotoField file={null} removed={false} onFileChange={vi.fn()} onRemove={vi.fn()} />)
    const input = screen.getByLabelText('Photo (optional)')
    const file = new File(['png'], 'photo.png', { type: 'image/png' })
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    fireEvent.change(input)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('ItemForm', () => {
  it('shows server field errors with aria-describedby linked', () => {
    render(<ItemForm errors={{ title: 'Choose another title.', photo: 'Photo could not be uploaded.' }} onSubmit={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveAttribute('aria-describedby', 'title-error')
    expect(screen.getByText('Choose another title.')).toBeInTheDocument()
  })
})

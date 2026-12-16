import { fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { describe, expect, it, vi } from 'vitest'
import { Modal } from './Modal.jsx'

describe('Modal', () => {
  it('Escape calls onClose and focus returns to the opener', () => {
    const opener = document.createElement('button')
    opener.textContent = 'Open'
    document.body.appendChild(opener)
    opener.focus()
    const onClose = vi.fn()

    const view = render(<Modal title="Edit item" titleId="edit-title" onClose={onClose}><button>Save</button></Modal>)
    expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
    view.unmount()
    expect(opener).toHaveFocus()
    opener.remove()
  })

  it('does not close when Escape or the backdrop is disabled', () => {
    const onClose = vi.fn()
    const view = render(
      <Modal title="Confirm" titleId="confirm-title" onClose={onClose} closeOnEscape={false} closeOnBackdrop={false}>
        <button>Continue</button>
      </Modal>,
    )

    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.mouseDown(document.querySelector('.dash-modal-backdrop'))

    expect(onClose).not.toHaveBeenCalled()
    view.unmount()
  })
})

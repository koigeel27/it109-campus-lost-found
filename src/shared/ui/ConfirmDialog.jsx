import { Modal } from './Modal.jsx'

export function ConfirmDialog({ title, message, confirmLabel = 'Confirm', busy = false, onConfirm, onCancel }) {
  return (
    <Modal title={title} titleId="confirm-title" onClose={onCancel} closeOnEscape={!busy} closeOnBackdrop={!busy}>
      <p>{message}</p>
      <div className="ui-actions">
        <button type="button" className="ui-btn ui-btn-danger" onClick={onConfirm} disabled={busy}>
          {busy ? 'Working...' : confirmLabel}
        </button>
        <button type="button" className="ui-btn ui-btn-secondary" onClick={onCancel} disabled={busy} data-autofocus>
          Cancel
        </button>
      </div>
    </Modal>
  )
}

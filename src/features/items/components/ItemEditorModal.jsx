import { useState } from 'react'
import { Modal } from '../../../shared/ui/Modal.jsx'
import { useToast } from '../../../shared/ui/Toast.jsx'
import { itemsApi } from '../api/ItemsApi.js'
import { ItemForm } from './ItemForm.jsx'

// Create or edit an item, then upload or remove its photo if asked.
export function ItemEditorModal({ item, onClose, onSaved }) {
  const { notify } = useToast()
  const [current, setCurrent] = useState(item)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState({})

  async function save({ fields, photoFile, removePhoto }) {
    setBusy(true)
    setErrors({})
    let saved
    try {
      saved = current ? await itemsApi.update(current.id, fields) : await itemsApi.create(fields)
    } catch (err) {
      setErrors({ ...(err.details ?? {}), form: err.message })
      notify(err.message, 'error')
      setBusy(false)
      return
    }
    try {
      if (photoFile) saved = await itemsApi.uploadPhoto(saved.id, photoFile)
      else if (removePhoto && current?.photo_url) saved = await itemsApi.removePhoto(saved.id)
    } catch (err) {
      // The item exists now; stay open in edit mode so the photo can be retried.
      setCurrent(saved)
      setErrors({ photo: err.message })
      notify('Item saved, but the photo was not.', 'error')
      setBusy(false)
      onSaved(saved, { keepOpen: true })
      return
    }
    notify(current ? 'Item updated.' : 'Item reported. An admin will review it.')
    setBusy(false)
    onSaved(saved)
  }

  return (
    <Modal title={current ? 'Edit item' : 'Report an item'} titleId="item-form-title" onClose={onClose} closeOnEscape={!busy} closeOnBackdrop={!busy}>
      {errors.form && !Object.keys(errors).some((k) => k !== 'form') && <p className="ui-error-text" role="alert">{errors.form}</p>}
      <ItemForm key={current?.id ?? 'new'} item={current} busy={busy} errors={errors} onSubmit={save} onCancel={onClose} />
    </Modal>
  )
}

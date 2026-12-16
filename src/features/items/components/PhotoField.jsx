import { useEffect, useState } from 'react'
import { MAX_PHOTO_BYTES, PHOTO_TYPES } from '../types.js'

// Client-side checks are a convenience only. The server checks again, by file contents.
export function validatePhotoFile(file) {
  if (!PHOTO_TYPES.includes(file.type)) return 'Choose a JPEG, PNG or WebP photo.'
  if (file.size > MAX_PHOTO_BYTES) return 'Photo must be 2 MB or smaller.'
  return ''
}

export function PhotoField({ currentUrl, alt, file, removed, serverError, onFileChange, onRemove }) {
  const [localError, setLocalError] = useState('')
  const [preview, setPreview] = useState('')

  useEffect(() => {
    if (!file) { setPreview(''); return undefined }
    let url = ''
    try {
      url = URL.createObjectURL(file)
      setPreview(url)
      const probe = new Image()
      probe.onerror = () => {
        setLocalError('The selected image cannot be previewed or decoded.')
        onFileChange(null)
        setPreview('')
      }
      probe.src = url
    } catch {
      setLocalError('A preview could not be created for this image.')
      setPreview('')
    }
    return () => URL.revokeObjectURL(url)
  }, [file])

  function handleChange(event) {
    const chosen = event.target.files?.[0]
    if (!chosen) return
    const problem = validatePhotoFile(chosen)
    setLocalError(problem)
    if (problem) { event.target.value = ''; onFileChange(null); return }
    onFileChange(chosen)
  }

  const shown = preview || (!removed ? currentUrl : '')
  const error = localError || serverError
  return (
    <div className="ui-field">
      <label htmlFor="photo-input">Photo (optional)</label>
      <div className="ui-photo-frame">
        {shown ? <img src={shown} alt={alt || 'Selected item photo'} loading="lazy" /> : <span className="ui-photo-empty">No photo</span>}
      </div>
      <input id="photo-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleChange} aria-describedby={error ? 'photo-error' : 'photo-help'} aria-invalid={Boolean(error)} />
      <p id="photo-help" className="ui-help">JPEG, PNG or WebP, up to 2 MB.</p>
      {(shown || file) && (
        <button type="button" className="ui-btn ui-btn-secondary" onClick={() => { setLocalError(''); onRemove() }}>
          Remove photo
        </button>
      )}
      {error && <p id="photo-error" className="ui-error-text" role="alert">{error}</p>}
    </div>
  )
}

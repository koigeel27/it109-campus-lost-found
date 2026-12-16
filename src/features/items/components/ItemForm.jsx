import { useEffect, useRef, useState } from 'react'
import { PhotoField } from './PhotoField.jsx'

const EMPTY = { title: '', type: 'lost', category: '', location: '', description: '' }

export function ItemForm({ item, busy, errors = {}, onSubmit, onCancel }) {
  const formRef = useRef(null)
  const [fields, setFields] = useState(
    item ? { title: item.title, type: item.type, category: item.category, location: item.location, description: item.description ?? '' } : EMPTY,
  )
  const [photoFile, setPhotoFile] = useState(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [step, setStep] = useState(0)
  const [isMobile, setIsMobile] = useState(() => window.matchMedia?.('(max-width: 639px)').matches ?? false)
  const set = (name) => (event) => setFields((f) => ({ ...f, [name]: event.target.value }))

  useEffect(() => {
    const media = window.matchMedia?.('(max-width: 639px)')
    if (!media) return undefined

    const update = (event) => setIsMobile(event.matches)
    setIsMobile(media.matches)
    media.addEventListener?.('change', update)
    return () => media.removeEventListener?.('change', update)
  }, [])

  const fieldProps = (name) => ({
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
  })
  const FieldError = ({ name }) => (errors[name] ? <p id={`${name}-error`} className="ui-error-text" role="alert">{errors[name]}</p> : null)

  const detailsFields = (
    <>
      <label className="ui-field">
        <span>Title <span className="required-mark" aria-hidden="true">*</span></span>
        <input required aria-required="true" maxLength={100} value={fields.title} onChange={set('title')} {...fieldProps('title')} />
      </label>
      <FieldError name="title" />
      <div className="item-form-grid">
        <label className="ui-field">
          Type
          <select required aria-required="true" value={fields.type} onChange={set('type')} {...fieldProps('type')}>
            <option value="lost">Lost</option>
            <option value="found">Found</option>
          </select>
        </label>
        <div className="ui-field">
          <label htmlFor="item-category">Category <span className="required-mark" aria-hidden="true">*</span></label>
          <input id="item-category" required aria-required="true" maxLength={50} value={fields.category} onChange={set('category')} {...fieldProps('category')} />
          <FieldError name="category" />
        </div>
      </div>
    </>
  )

  const locationFields = (
    <>
      <div className="ui-field">
        <label htmlFor="item-location">Location <span className="required-mark" aria-hidden="true">*</span></label>
        <input id="item-location" required aria-required="true" maxLength={100} value={fields.location} onChange={set('location')} {...fieldProps('location')} />
        <FieldError name="location" />
      </div>
      <label className="ui-field">
        Description
        <textarea maxLength={500} value={fields.description} onChange={set('description')} {...fieldProps('description')} />
      </label>
      <FieldError name="description" />
    </>
  )

  const photoField = (
    <PhotoField
      currentUrl={item?.photo_url}
      alt={item ? item.photoAlt : undefined}
      file={photoFile}
      removed={removePhoto}
      serverError={errors.photo}
      onFileChange={(file) => { setPhotoFile(file); setRemovePhoto(false) }}
      onRemove={() => { setPhotoFile(null); setRemovePhoto(true) }}
    />
  )

  function nextStep() {
    const currentStep = formRef.current?.querySelector(`[data-form-step="${step}"]`)
    const invalidField = currentStep?.querySelector(':invalid')
    if (invalidField) {
      invalidField.focus()
      invalidField.reportValidity()
      return
    }
    setStep((current) => Math.min(current + 1, 2))
  }

  return (
    <form
      ref={formRef}
      className="item-form"
      aria-busy={busy}
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit({ fields, photoFile, removePhoto })
      }}
    >
      {isMobile ? (
        <>
          <ol className="item-form-stepper" aria-label="Report item steps">
            {['Details', 'Location', 'Photo'].map((label, index) => (
              <li key={label} aria-current={step === index ? 'step' : undefined}>
                <span>{index + 1}</span>{label}
              </li>
            ))}
          </ol>
          <p className="ui-help">Step {step + 1} of 3 · {['Details', 'Location', 'Photo'][step]}</p>
          <div data-form-step="0" hidden={step !== 0}>{detailsFields}</div>
          <div data-form-step="1" hidden={step !== 1}>{locationFields}</div>
          <div data-form-step="2" hidden={step !== 2}>{photoField}</div>
        </>
      ) : (
        <>
          {detailsFields}
          {locationFields}
          {photoField}
        </>
      )}
      <div className="ui-actions">
        {isMobile && step > 0 && (
          <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setStep((current) => Math.max(current - 1, 0))} disabled={busy}>Back</button>
        )}
        {isMobile && step < 2 ? (
          <button type="button" className="ui-btn ui-form-submit" onClick={nextStep} disabled={busy}>Continue</button>
        ) : (
          <button type="submit" className="ui-btn ui-form-submit" disabled={busy} aria-busy={busy}>
            {busy && <span className="ui-btn-spinner" aria-hidden="true" />}
            {busy ? 'Saving...' : 'Save'}
          </button>
        )}
        <button type="button" className="ui-btn ui-btn-secondary" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  )
}

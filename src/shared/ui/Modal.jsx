import { useEffect, useRef } from 'react'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Dialog with focus kept inside, Escape to close, and focus returned on close.
export function Modal({ title, titleId, onClose, children, closeOnEscape = true, closeOnBackdrop = true, id, className = '', backdropClassName = '' }) {
  const ref = useRef(null)
  const closeConfig = useRef({ onClose, closeOnEscape })
  closeConfig.current = { onClose, closeOnEscape }

  useEffect(() => {
    const previous = document.activeElement
    const first = ref.current?.querySelector('[data-autofocus]:not([disabled])') ?? ref.current?.querySelector(FOCUSABLE)
    first?.focus()
    function onKey(event) {
      if (event.key === 'Escape') {
        if (closeConfig.current.closeOnEscape) closeConfig.current.onClose()
        return
      }
      if (event.key !== 'Tab') return
      const nodes = [...ref.current.querySelectorAll(FOCUSABLE)]
      if (nodes.length === 0) return
      const [head, tail] = [nodes[0], nodes[nodes.length - 1]]
      if (event.shiftKey && document.activeElement === head) {
        event.preventDefault()
        tail.focus()
      } else if (!event.shiftKey && document.activeElement === tail) {
        event.preventDefault()
        head.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
  }, [])

  return (
    <div className={`dash-modal-backdrop ${backdropClassName}`.trim()} role="presentation" onMouseDown={(e) => e.target === e.currentTarget && closeOnBackdrop && onClose()}>
      <section id={id} className={`dash-modal ${className}`.trim()} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref}>
        <h2 id={titleId}>{title}</h2>
        {children}
      </section>
    </div>
  )
}

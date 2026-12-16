export function Spinner({ label = 'Loading...' }) {
  return (
    <p className="ui-loading" role="status">
      <span className="ui-spinner" aria-hidden="true" /> {label}
    </p>
  )
}

export function EmptyState({ children }) {
  return <p className="dash-empty">{children}</p>
}

export function ErrorNotice({ children, onRetry }) {
  if (!children) return null
  return (
    <div className="dash-error" role="alert">
      <p>{children}</p>
      {onRetry && (
        <button type="button" className="ui-btn ui-btn-secondary" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

// Status is always text as well as color.
export function Badge({ tone = 'neutral', children }) {
  return <span className={`ui-badge ui-badge-${tone}`}>{children}</span>
}

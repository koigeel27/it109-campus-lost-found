// Shows each step of a live test with its real HTTP status. aria-live announces results.
export function ResultList({ results, empty = 'Nothing run yet.' }) {
  return (
    <ol className="ui-results" aria-live="polite">
      {results.length === 0 && <li className="ui-help">{empty}</li>}
      {results.map((r, i) => (
        <li key={i} className={`ui-result-${r.tone === 'neutral' ? 'neutral' : r.ok ? 'ok' : 'bad'}`}>
          <span className="ui-result-badge">{r.badge ?? (r.ok ? 'PASS' : 'FAIL')}</span> {r.label}
          {r.status !== undefined && <code> → {r.status}</code>}
          {r.note && <span className="ui-help"> {r.note}</span>}
        </li>
      ))}
    </ol>
  )
}

export function Panel({ id, title, description, children }) {
  return (
    <section className="ui-panel" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <p className="ui-help">{description}</p>
      {children}
    </section>
  )
}

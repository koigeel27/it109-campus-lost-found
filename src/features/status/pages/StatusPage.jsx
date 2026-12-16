import { useState } from 'react'
import { supabase } from '../../../lib/supabase.js'
import { claimsApi } from '../../claims/index.js'
import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx'

export function StatusPage() {
  const [running, setRunning] = useState(null)
  const [error, setError] = useState('')
  const [system, setSystem] = useState(null)
  const [chain, setChain] = useState(null)
  const [lastChecked, setLastChecked] = useState(null)

  async function checkSystem() {
    setRunning('system'); setError(''); setSystem(null); setChain(null); setLastChecked(null)
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('systems-health')
      if (invokeError) throw invokeError
      setSystem(typeof data === 'string' ? JSON.parse(data) : data)
      setLastChecked(new Date())
    } catch {
      setError('System status unavailable.')
    } finally { setRunning(null) }
  }

  async function checkChain() {
    setRunning('claims'); setError(''); setSystem(null); setChain(null); setLastChecked(null)
    try {
      setChain(await claimsApi.health())
      setLastChecked(new Date())
    } catch {
      setError('Claims chain unavailable.')
    } finally { setRunning(null) }
  }

  return (
    <>
      <h1 className="ui-page-title">System status</h1>
      <p className="ui-help">Accounts, Items and Claims are separate services. Systems Health calls them from the server and combines the answers.</p>
      <div className="ui-actions">
        <button type="button" className="ui-btn" onClick={checkSystem} disabled={running !== null}>{running === 'system' ? 'Checking...' : 'Check system'}</button>
        <button type="button" className="ui-btn ui-btn-secondary" onClick={checkChain} disabled={running !== null}>{running === 'claims' ? 'Checking...' : 'Check claims chain'}</button>
      </div>
      <section aria-live="polite" className="ui-panel">
        {lastChecked && <p className="ui-help">Last successful check: {lastChecked.toLocaleString()}</p>}
        {error && <p role="alert" className="ui-error-text">{error}</p>}
        {!error && !system && !chain && <p className="ui-help">Run a check to see the result.</p>}
        {system && (
          <>
            <h2>Overall: <StatusBadge status={system.system} /></h2>
            <ul className="ui-plain-list">
              {(Array.isArray(system.services) ? system.services : []).map((s) => (
                <li key={s.service}>{s.service}: <StatusBadge status={s.status} /> <span className="ui-help">({typeof s.ms === 'number' ? `${s.ms} ms` : 'no timing'})</span></li>
              ))}
            </ul>
          </>
        )}
        {chain && (
          <>
            <h2>Claims: <StatusBadge status={chain.status} /></h2>
            <ul className="ui-plain-list">
              <li>Items: <StatusBadge status={chain.depends_on?.items} /></li>
              <li>Accounts: <StatusBadge status={chain.depends_on?.accounts} /></li>
              <li>Database: <StatusBadge status={chain.database} /></li>
            </ul>
          </>
        )}
      </section>
    </>
  )
}

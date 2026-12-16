import { useState } from 'react'
import { integrationsApi } from '../api/IntegrationsApi.js'
import { Panel, ResultList } from './ResultList.jsx'

export function RpcPanel() {
  const [results, setResults] = useState([])
  const [summary, setSummary] = useState(null)
  const [busy, setBusy] = useState(false)

  async function run() {
    setBusy(true)
    setResults([])
    setSummary(null)
    try {
      const data = await integrationsApi.dailySummary()
      setSummary(data.summary)
      setResults([{ ok: true, label: 'Called Postgres function daily_summary()', status: 200 }])
    } catch (err) {
      setResults([{ ok: false, label: 'RPC call failed', status: err.status, note: err.message }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel id="rpc-h" title="2. RPC (database function)" description="rpc-daily-summary calls the Postgres function public.daily_summary(). The counting happens inside the database.">
      <button type="button" className="ui-btn" onClick={run} disabled={busy}>{busy ? 'Running...' : 'Call daily_summary()'}</button>
      <ResultList results={results} />
      {summary && (
        <dl className="ui-facts" aria-label="Summary returned by the database function">
          {Object.entries(summary).map(([k, v]) => <div key={k}><dt>{k.replaceAll('_', ' ')}</dt><dd>{v}</dd></div>)}
        </dl>
      )}
    </Panel>
  )
}

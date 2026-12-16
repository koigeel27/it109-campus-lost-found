import { useState } from 'react'
import { itemsApi } from '../../items/index.js'
import { Panel, ResultList } from './ResultList.jsx'

// Runs a real create → read → update → delete sequence against items-service.
export function RestPanel() {
  const [results, setResults] = useState([])
  const [busy, setBusy] = useState(false)

  async function run() {
    setBusy(true)
    setResults([])
    const log = (entry) => setResults((r) => [...r, entry])
    const client = itemsApi.client
    let id
    try {
      const created = await client.send('POST', '/items', { body: { title: 'REST test item', type: 'lost', category: 'Test', location: 'Integration page', description: 'Created by the REST sequence.' } })
      id = created.data.id
      log({ ok: created.status === 201, label: 'POST /items (create)', status: created.status })
      const read = await client.send('GET', `/items/${id}`)
      log({ ok: read.status === 200, label: 'GET /items/:id (read)', status: read.status })
      const updated = await client.send('PATCH', `/items/${id}`, { body: { title: 'REST test item (edited)', type: 'lost', category: 'Test', location: 'Integration page', description: '' } })
      log({ ok: updated.status === 200 && updated.data.title.endsWith('(edited)'), label: 'PATCH /items/:id (update)', status: updated.status })
      const removed = await client.send('DELETE', `/items/${id}`)
      id = undefined
      log({ ok: removed.status === 204, label: 'DELETE /items/:id (delete)', status: removed.status })
    } catch (err) {
      log({ ok: false, label: 'Sequence stopped', status: err.status, note: err.message })
      if (id) await client.send('DELETE', `/items/${id}`).catch(() => {})
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel id="rest-h" title="1. REST API" description="Create, read, update and delete one item through items-service. The test item is removed at the end.">
      <button type="button" className="ui-btn" onClick={run} disabled={busy}>{busy ? 'Running...' : 'Run REST sequence'}</button>
      <ResultList results={results} />
    </Panel>
  )
}

import { useState } from 'react'
import { accountsApi } from '../../accounts/index.js'
import { Panel, ResultList } from './ResultList.jsx'

export function EmailPanel() {
  const [results, setResults] = useState([])
  const [busy, setBusy] = useState(false)

  async function run() {
    setBusy(true)
    setResults([])
    try {
      const data = await accountsApi.testEmail()
      if (data?.dry_run === true || data?.provider_id === 'dry-run') {
        setResults([{
          ok: false,
          badge: 'DRY RUN',
          tone: 'neutral',
          label: 'Dry-run mode: no email was sent.',
          status: 200,
          note: 'Resend was not contacted.',
        }])
      } else if (data?.sent === true) {
        const providerId = typeof data.provider_id === 'string' && data.provider_id
          ? `(id ${data.provider_id.slice(0, 8)}…)`
          : ''
        setResults([{
          ok: true,
          label: data.provider === 'resend' ? 'Resend accepted the message.' : 'Email send confirmed.',
          status: 200,
          note: providerId,
        }])
      } else {
        setResults([{
          ok: false,
          badge: 'UNKNOWN',
          tone: 'neutral',
          label: 'Email delivery status could not be confirmed.',
          status: 200,
          note: 'No successful email status was returned.',
        }])
      }
    } catch (err) {
      setResults([{
        ok: false,
        label: 'Email request failed.',
        status: Number.isFinite(err?.status) ? err.status : undefined,
        note: typeof err?.message === 'string' ? err.message : 'The email send could not be completed.',
      }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel id="mail-h" title="4. Third-party API (Resend email)" description="Tests email sending to your signed-in address. When EMAIL_DRY_RUN is enabled, no email is sent. The API key stays on the server.">
      <button type="button" className="ui-btn" onClick={run} disabled={busy}>{busy ? 'Sending...' : 'Send test email to me'}</button>
      <ResultList results={results} />
    </Panel>
  )
}

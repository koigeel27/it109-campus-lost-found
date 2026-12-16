import { useState } from 'react'
import { claimsApi } from '../../claims/index.js'
import { integrationsApi } from '../api/IntegrationsApi.js'
import { Panel, ResultList } from './ResultList.jsx'

export function WebhookPanel() {
  const [results, setResults] = useState([])
  const [busy, setBusy] = useState(false)

  async function sendSigned() {
    setBusy(true)
    setResults([])
    try {
      const { webhook } = await claimsApi.webhookTest()
      const status = typeof webhook?.status === 'string' ? webhook.status : undefined
      const reason = typeof webhook?.reason === 'string' && webhook.reason
        ? `(${webhook.reason})`
        : ''
      const outcomes = {
        sent: { ok: true, badge: 'SENT', label: 'Resend accepted the notification.', note: reason },
        skipped: { ok: false, badge: 'SKIPPED', tone: 'neutral', label: 'Email notification skipped.', note: reason || '(your email notices are off)' },
        dry_run: { ok: false, badge: 'DRY RUN', tone: 'neutral', label: 'Dry-run mode: no email was sent.', note: 'Resend was not contacted.' },
        failed: { ok: false, label: 'Email notification failed.', note: reason || 'The notification could not be sent.' },
      }
      const hasKnownStatus = typeof status === 'string' && Object.prototype.hasOwnProperty.call(outcomes, status)
      const outcome = hasKnownStatus
        ? outcomes[status]
        : { ok: false, badge: 'UNKNOWN', tone: 'neutral', label: 'Email notification status could not be confirmed.', note: 'Unexpected webhook response.' }
      setResults([{ ...outcome, status }])
    } catch (err) {
      setResults([{
        ok: false,
        label: 'Signed event failed.',
        status: Number.isFinite(err?.status) ? err.status : undefined,
        note: typeof err?.message === 'string' ? err.message : '',
      }])
    } finally {
      setBusy(false)
    }
  }

  async function sendUnsigned() {
    setBusy(true)
    try {
      const { status } = await integrationsApi.webhookWithoutSignature()
      setResults((r) => [...r, { ok: status === 401, label: 'Same endpoint, no signature (must be rejected)', status }])
    } catch (err) {
      setResults((r) => [...r, {
        ok: false,
        label: 'Unsigned webhook check failed.',
        status: Number.isFinite(err?.status) ? err.status : undefined,
        note: typeof err?.message === 'string' ? err.message : '',
      }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel id="hook-h" title="3. Webhook" description="claims-service signs each event (HMAC-SHA-256 with a timestamp). The receiver rejects missing, wrong, tampered or old signatures.">
      <div className="ui-actions">
        <button type="button" className="ui-btn" onClick={sendSigned} disabled={busy}>Send signed test event</button>
        <button type="button" className="ui-btn ui-btn-secondary" onClick={sendUnsigned} disabled={busy}>Call without signature</button>
      </div>
      <ResultList results={results} />
    </Panel>
  )
}

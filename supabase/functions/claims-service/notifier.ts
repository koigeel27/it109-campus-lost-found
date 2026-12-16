import { env, functionsBase } from '../_shared/config.ts'
import { signBody } from '../_shared/signing.ts'

export interface ClaimEvent {
  event: 'claim.created' | 'integration.test'
  claim_id: string
  item_id: string
  item_title: string
  owner_id: string
}
export type NotifyResult = { status: 'sent' | 'skipped' | 'failed' | 'dry_run'; reason?: string }

// Sends a signed webhook to webhook-claim-created. A failure here never fails
// the claim itself; the caller just reports the outcome.
export class WebhookNotifier {
  constructor(
    private fetcher: typeof fetch = fetch,
    private settings: {
      baseUrl?: () => string
      webhookSecret?: () => string
    } = {},
  ) {}

  async notify(event: ClaimEvent): Promise<NotifyResult> {
    try {
      const body = JSON.stringify(event)
      const baseUrl = this.settings.baseUrl ? this.settings.baseUrl() : functionsBase()
      const secret = this.settings.webhookSecret ? this.settings.webhookSecret() : env('WEBHOOK_SECRET')
      const res = await this.fetcher(`${baseUrl}/webhook-claim-created`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-webhook-signature': await signBody(secret, body) },
        body,
        signal: AbortSignal.timeout(10_000),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.dry_run) return { status: 'dry_run' }
      if (res.ok && data.failed) return { status: 'failed', reason: String(data.reason ?? 'previous failure') }
      if (res.ok) return data.skipped ? { status: 'skipped', reason: String(data.reason ?? 'preference') } : { status: 'sent' }
      return { status: 'failed', reason: String(data?.error?.code ?? res.status) }
    } catch (err) {
      console.error('webhook call failed', err)
      return { status: 'failed', reason: 'unreachable' }
    }
  }
}

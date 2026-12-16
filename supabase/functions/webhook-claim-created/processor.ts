import type { EmailClient } from '../_shared/email.ts'
import type { ServiceClient } from '../_shared/serviceClient.ts'
import { AppError } from '../_shared/errors.ts'
import type { DeliveryRecord, WebhookDeliveryRepository, WebhookEventType } from './deliveries.ts'

export interface ClaimWebhook {
  event: WebhookEventType
  claim_id: string
  item_id: string
  item_title: string
  owner_id: string
}

interface Deps {
  deliveries: Pick<WebhookDeliveryRepository, 'reserve' | 'complete'>
  services: Pick<ServiceClient, 'call'>
  email: Pick<EmailClient, 'send'>
}

export class WebhookProcessor {
  constructor(private d: Deps) {}

  async deliver(event: ClaimWebhook) {
    const reservation = await this.d.deliveries.reserve(event.claim_id, event.event)
    if (reservation.previous) return this.previousResult(reservation.previous)

    try {
      const owner = await this.d.services.call('accounts-service', `/internal/users/${event.owner_id}`)
      if (owner.notify_claim_email === false) {
        await this.d.deliveries.complete(reservation.id, 'skipped', 'preference')
        return { delivered: false, skipped: true, reason: 'preference' }
      }

      const text = event.event === 'integration.test'
        ? 'This is a test notification from the claim webhook. The integration works.'
        : `Someone has filed a claim for your item "${event.item_title}". Log in to Campus Lost & Found to follow up.`
      const delivery = await this.d.email.send({
        to: owner.email,
        subject: event.event === 'integration.test' ? 'Webhook test' : 'New claim on your item',
        text,
      })
      if (delivery.status === 'dry_run') {
        await this.d.deliveries.complete(reservation.id, 'dry_run', 'email_dry_run')
        return { delivered: false, skipped: false, dry_run: true }
      }
      await this.d.deliveries.complete(
        reservation.id,
        'sent',
        event.event === 'integration.test' ? 'integration test' : null,
      )
      return { delivered: true, skipped: false }
    } catch (err) {
      const reason = err instanceof AppError ? err.code : 'unknown'
      try {
        await this.d.deliveries.complete(reservation.id, 'failed', reason)
      } catch (recordError) {
        console.error('webhook failure could not be recorded', recordError)
      }
      throw err
    }
  }

  private previousResult(previous: DeliveryRecord) {
    if (previous.status === 'sent') return { delivered: true, skipped: false, duplicate: true }
    if (previous.status === 'dry_run') {
      return { delivered: false, skipped: false, dry_run: true, duplicate: true }
    }
    if (previous.status === 'skipped') {
      return { delivered: false, skipped: true, reason: previous.reason ?? 'preference', duplicate: true }
    }
    return { delivered: false, skipped: false, failed: true, reason: previous.reason ?? 'previous failure', duplicate: true }
  }
}

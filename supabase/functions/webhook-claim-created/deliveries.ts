import type { Db } from '../_shared/db.ts'

export type DeliveryStatus = 'sent' | 'failed' | 'skipped' | 'dry_run'
export type WebhookEventType = 'claim.created' | 'integration.test'

export interface DeliveryRecord {
  id: string
  status: DeliveryStatus
  reason: string | null
}

export type DeliveryReservation =
  | { id: string; previous: null }
  | { id: null; previous: DeliveryRecord }

export class WebhookDeliveryRepository {
  constructor(private db: Db) {}

  async reserve(claimId: string, event: WebhookEventType): Promise<DeliveryReservation> {
    return await this.db.transaction(async (tx) => {
      await tx.query(`select pg_advisory_xact_lock(hashtext($1))`, [`${claimId}:${event}`])
      const recent = await tx.query<DeliveryRecord>(
        `select id, status, reason from claims.webhook_deliveries
         where claim_id = $1 and event = $2 and created_at >= now() - interval '5 minutes'
         order by created_at desc limit 1`,
        [claimId, event],
      )
      if (recent[0]) return { id: null, previous: recent[0] }

      const inserted = await tx.query<{ id: string }>(
        `insert into claims.webhook_deliveries (claim_id, event, provider, status, reason)
         values ($1, $2, 'resend', 'failed', 'processing') returning id`,
        [claimId, event],
      )
      if (!inserted[0]) throw new Error('Webhook delivery reservation was not inserted.')
      return { id: inserted[0].id, previous: null }
    })
  }

  async complete(id: string, status: DeliveryStatus, reason: string | null) {
    const provider = status === 'dry_run' ? 'dry_run' : 'resend'
    await this.db.transaction(
      async (tx) => {
        await tx.query(
          `update claims.webhook_deliveries set status = $2, reason = $3, provider = $4 where id = $1`,
          [id, status, reason, provider],
        )
      },
      { actorType: 'service', serviceName: 'webhook' },
    )
  }
}

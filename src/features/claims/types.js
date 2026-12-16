import { BaseModel } from '../../shared/models/BaseModel.js'
import { capitalize, formatDateTime } from '../../shared/utils/format.js'

const TONE = { pending: 'warn', approved: 'ok', rejected: 'danger' }

export class Claim extends BaseModel {
  get isPending() { return this.status === 'pending' }
  get statusLabel() { return capitalize(this.status) }
  get statusTone() { return TONE[this.status] ?? 'neutral' }
  get createdLabel() { return formatDateTime(this.created_at) }
  isMadeBy(user) { return Boolean(user) && this.claimant_id === user.id }
}

export const MAX_CLAIM_MESSAGE = 500
export const NOTIFICATION_TEXT = {
  sent: 'The email provider accepted the notification.',
  skipped: 'The owner has email notices turned off.',
  failed: 'The email notification could not be sent.',
  dry_run: 'Dry-run mode is enabled; no email was sent.',
}

const UNKNOWN_NOTIFICATION_TEXT = 'The email notification status could not be confirmed.'

export function getNotificationText(status) {
  if (typeof status !== 'string' || !Object.prototype.hasOwnProperty.call(NOTIFICATION_TEXT, status)) {
    return UNKNOWN_NOTIFICATION_TEXT
  }
  return NOTIFICATION_TEXT[status]
}

import { BaseModel } from '../../shared/models/BaseModel.js'
import { capitalize, formatDate } from '../../shared/utils/format.js'

export const ITEM_TYPES = ['lost', 'found']
export const ITEM_STATUSES = ['pending', 'verified', 'claimed', 'returned']
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const STATUS_TONE = { pending: 'warn', verified: 'info', claimed: 'accent', returned: 'ok' }

export class Item extends BaseModel {
  get isPending() { return this.status === 'pending' }
  get isVerified() { return this.status === 'verified' }
  get typeLabel() { return capitalize(this.type) }
  get statusLabel() { return capitalize(this.status) }
  get statusTone() { return STATUS_TONE[this.status] ?? 'neutral' }
  get createdLabel() { return formatDate(this.created_at) }
  get photoAlt() { return `Photo of ${this.title}` }
  isOwnedBy(user) { return Boolean(user) && this.owner_id === user.id }
  // Owners edit while the item is pending. Admins can always edit.
  canBeEditedBy(user, isAdmin = false) { return isAdmin || (this.isOwnedBy(user) && this.isPending) }
  canBeClaimedBy(user) { return this.isVerified && !this.isOwnedBy(user) }
}

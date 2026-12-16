import { BaseModel } from '../../shared/models/BaseModel.js'
import { formatDate } from '../../shared/utils/format.js'

export class Profile extends BaseModel {
  get isAdmin() { return this.role === 'admin' }
  get displayName() { return this.full_name || this.email || 'Campus member' }
  get joinedLabel() { return formatDate(this.created_at) }
}

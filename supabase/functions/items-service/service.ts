import type { Db, Queryable } from '../_shared/db.ts'
import { AppError, forbidden, notFound } from '../_shared/errors.ts'
import type { AuthUser } from '../_shared/auth.ts'
import type { AuditService } from '../_shared/audit.ts'
import type { StorageClient } from '../_shared/storage.ts'
import type { ServiceClient } from '../_shared/serviceClient.ts'
import { Validator } from '../_shared/validation.ts'
import { STATUSES, type ItemRow, type ItemStore, type Status } from './repository.ts'
import { BUCKET, readPhoto } from './photo.ts'

function userDbContext(user: AuthUser) {
  return {
    actorType: 'user' as const,
    userId: user.id,
    userRole: user.role,
    serviceName: 'items' as const,
  }
}

const serviceDbContext = {
  actorType: 'service' as const,
  serviceName: 'items' as const,
}

// Allowed status changes an admin can make by hand.
export const TRANSITIONS: Record<Status, Status[]> = {
  pending: ['verified'],
  verified: ['claimed', 'pending'],
  claimed: ['returned', 'verified'],
  returned: [],
}

interface Deps {
  db: Db
  repo: (q: Queryable) => ItemStore
  audit: AuditService
  storage: Pick<StorageClient, 'upload' | 'remove' | 'signedUrl'>
  services: Pick<ServiceClient, 'call'>
  newId?: () => string
}

export class ItemService {
  constructor(private d: Deps) {}

  private newId = () => (this.d.newId ?? (() => crypto.randomUUID()))()

  private async toDto(row: ItemRow) {
    const { photo_path, ...rest } = row
    // The raw storage path is never returned, only a 60-minute signed URL.
    const photo_url = photo_path ? await this.d.storage.signedUrl(photo_path, 3600) : null
    return { ...rest, photo_url }
  }

  // A pending item that is not yours is reported as "not found", not "forbidden".
  private canView(row: ItemRow, user: AuthUser) {
    return row.status !== 'pending' || row.owner_id === user.id || user.role === 'admin'
  }

  private async load(id: string, user: AuthUser) {
    const row = await this.d.repo(this.d.db).find(id)
    if (!row || !this.canView(row, user)) throw notFound('That item was not found.')
    return row
  }

  private canEdit(row: ItemRow, user: AuthUser) {
    if (user.role === 'admin') return true
    return row.owner_id === user.id && row.status === 'pending'
  }

  parseFields(body: Record<string, unknown>) {
    const v = new Validator()
    const data = {
      title: v.text(body.title, 'title', { max: 100 }),
      type: v.oneOf(body.type, 'type', ['lost', 'found'] as const),
      category: v.text(body.category, 'category', { max: 50 }),
      location: v.text(body.location, 'location', { max: 100 }),
      description: v.text(body.description ?? '', 'description', { max: 500, required: false, multiline: true }) ?? '',
    }
    v.done()
    return data as { title: string; type: string; category: string; location: string; description: string }
  }

  async list(user: AuthUser, q: URLSearchParams, limit: number, offset: number) {
    const v = new Validator()
    const type = q.get('type') ? v.oneOf(q.get('type'), 'type', ['lost', 'found'] as const) : undefined
    const status = q.get('status') ? v.oneOf(q.get('status'), 'status', STATUSES) : undefined
    const search = q.get('q')?.trim()
    if (search && search.length > 100) v.text(search, 'q', { max: 100 })
    v.done()
    const { rows, total } = await this.d.repo(this.d.db).list(
      { q: search || undefined, type, status, category: q.get('category')?.trim().slice(0, 50) || undefined, mine: q.get('mine') === 'true' },
      { id: user.id, isAdmin: user.role === 'admin' },
      limit,
      offset,
    )
    return { items: await Promise.all(rows.map((r) => this.toDto(r))), page: { limit, offset, total } }
  }

  async get(user: AuthUser, id: string) {
    return this.toDto(await this.load(id, user))
  }

  async create(user: AuthUser, body: Record<string, unknown>) {
    const data = this.parseFields(body)
    return this.toDto(await this.d.repo(this.d.db).insert(user.id, data))
  }

  async update(user: AuthUser, id: string, body: Record<string, unknown>) {
    const row = await this.load(id, user)
    if (!this.canEdit(row, user)) throw forbidden('Only the owner can edit an item, and only while it is pending.')
    const data = this.parseFields(body)
    const adminEdit = user.role === 'admin' && row.owner_id !== user.id
    const updated = await this.d.db.transaction(async (tx) => {
      const result = await this.d.repo(tx).update(id, data)
      if (!result) throw notFound('That item was not found.')
      if (adminEdit) await this.d.audit.record(tx, { actorId: user.id, action: 'item.admin_edit', targetId: id, meta: { status: row.status } })
      return result
    })
    return this.toDto(updated)
  }


  async changeStatus(
    user: AuthUser,
    id: string,
    body: Record<string, unknown>,
    opts: { internal?: boolean; claimId?: string } = {},
  ) {
    const v = new Validator()
    const next = v.oneOf(body.status, 'status', STATUSES)
    v.done()

    const updated = await this.d.db.transaction(async (tx) => {
      const repo = this.d.repo(tx)

      // Acquire the row lock before reading its current status.
      const row = await repo.findForUpdate(id)
      if (!row) throw notFound('That item was not found.')

      const from = row.status

      // Preserve internal claim-service idempotency.
      if (opts.internal && opts.claimId && from === 'claimed' && next === 'claimed') {
        if (await repo.wasClaimedBy(id, opts.claimId)) return row
      }

      if (opts.internal && opts.claimId && from === 'claimed' && next === 'verified') {
        if (!(await repo.wasClaimedBy(id, opts.claimId))) {
          throw new AppError(409, 'conflict', 'This item was not claimed by that claim.')
        }
      }

      if (!TRANSITIONS[from].includes(next as Status)) {
        throw new AppError(409, 'conflict', `An item that is ${from} cannot become ${next}.`)
      }

      const result = await repo.setStatus(id, next as Status)
      if (!result) throw notFound('That item was not found.')

      await this.d.audit.record(tx, {
        actorId: user.id,
        action: from === 'pending' && next === 'verified'
          ? 'item.verify'
          : 'item.status_change',
        targetId: id,
        meta: {
          from,
          to: next,
          via: opts.internal ? 'claims-service' : 'admin',
          ...(opts.claimId ? { claim_id: opts.claimId } : {}),
        },
      })

      return result
    })

    return this.toDto(updated)
  }

  async remove(user: AuthUser, id: string) {
    const row = await this.load(id, user)
    if (!this.canEdit(row, user)) throw forbidden('Only the owner can delete an item, and only while it is pending.')
    await this.d.db.transaction(async (tx) => {
      await this.d.repo(tx).remove(id)
      if (user.role === 'admin') await this.d.audit.record(tx, { actorId: user.id, action: 'item.admin_delete', targetId: id, meta: { status: row.status } })
    })
    if (row.photo_path) {
      try {
        await this.d.storage.remove(row.photo_path)
      } catch (err) {
        console.error('photo cleanup failed', err) // the item is already gone; do not fail the request
      }
    }
    try {
      await this.d.services.call('claims-service', `/internal/items/${id}/closed`, {
        method: 'POST',
      })
    } catch (err) {
      console.error('pending claims could not be closed after item deletion', err)
    }
  }

  // ---- photo ----
  async setPhoto(user: AuthUser, id: string, req: Request) {
    const row = await this.load(id, user)
    if (!this.canEdit(row, user)) throw forbidden('Only the owner can change the photo, and only while the item is pending.')
    const { bytes, type } = await readPhoto(req)
    const path = `items/${id}/${this.newId()}.${type.ext}` // the uploaded file name is never used
    await this.d.storage.upload(path, bytes, type.mime)
    let updated: ItemRow | null
    try {
      updated = await this.d.repo(this.d.db).setPhoto(id, path)
    } catch (err) {
      await this.d.storage.remove(path)
      throw err
    }
    if (row.photo_path) await this.d.storage.remove(row.photo_path)
    return this.toDto(updated!)
  }

  async deletePhoto(user: AuthUser, id: string) {
    const row = await this.load(id, user)
    if (!this.canEdit(row, user)) throw forbidden('Only the owner can remove the photo, and only while the item is pending.')
    const updated = await this.d.repo(this.d.db).setPhoto(id, null)
    if (row.photo_path) await this.d.storage.remove(row.photo_path)
    return this.toDto(updated!)
  }

  // ---- internal (service token) ----
  async internalGet(id: string) {
    const row = await this.d.repo(this.d.db).find(id)
    if (!row) throw notFound('That item was not found.')
    return { id: row.id, owner_id: row.owner_id, title: row.title, status: row.status }
  }
}
export { BUCKET }

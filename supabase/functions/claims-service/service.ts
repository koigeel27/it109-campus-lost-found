import type { Db, Queryable } from '../_shared/db.ts'
import type { AuditService } from '../_shared/audit.ts'
import type { AuthUser } from '../_shared/auth.ts'
import { AppError, forbidden, notFound } from '../_shared/errors.ts'
import type { ServiceClient } from '../_shared/serviceClient.ts'
import { Validator } from '../_shared/validation.ts'
import type { ClaimStore } from './repository.ts'
import type { WebhookNotifier } from './notifier.ts'

function userDbContext(user: AuthUser) {
  return {
    actorType: 'user' as const,
    userId: user.id,
    userRole: user.role,
    serviceName: 'claims' as const,
  }
}

const serviceDbContext = {
  actorType: 'service' as const,
  serviceName: 'claims' as const,
}

interface Deps {
  db: Db
  repo: (q: Queryable) => ClaimStore
  audit: AuditService
  services: Pick<ServiceClient, 'call'>
  notifier: Pick<WebhookNotifier, 'notify'>
}

export class ClaimService {
  constructor(private d: Deps) {}

  private canView(claim: any, user: AuthUser) {
    return user.role === 'admin' || claim.claimant_id === user.id || claim.item_owner_id === user.id
  }

  private async load(id: string, user: AuthUser) {
    const claim = await this.d.repo(this.d.db).find(id)
    if (!claim || !this.canView(claim, user)) throw notFound('That claim was not found.')
    return claim
  }

  // The item is checked through items-service. This service never reads items.items.
  async create(user: AuthUser, body: Record<string, unknown>) {
    const v = new Validator()
    const itemId = v.uuid(body.item_id, 'item_id')
    const message = v.text(body.message, 'message', { max: 500, multiline: true })
    v.done()
    let item: { id: string; owner_id: string; title: string; status: string }
    try {
      item = await this.d.services.call('items-service', `/internal/items/${itemId}`)
    } catch (err) {
      if (err instanceof AppError && err.status === 404) throw notFound('That item was not found.')
      throw err
    }
    if (item.status !== 'verified') throw new AppError(409, 'conflict', 'This item cannot be claimed right now.')
    if (item.owner_id === user.id) throw new AppError(409, 'conflict', 'You cannot claim an item you reported yourself.')
    const claim = await this.d.repo(this.d.db).insert({
      item_id: item.id,
      item_title: item.title,
      item_owner_id: item.owner_id,
      claimant_id: user.id,
      claimant_name: user.fullName || 'A campus member',
      message: message!,
    })
    const notification = await this.d.notifier.notify({
      event: 'claim.created',
      claim_id: claim.id,
      item_id: claim.item_id,
      item_title: claim.item_title,
      owner_id: item.owner_id,
    })
    return { ...claim, notification }
  }

  async list(user: AuthUser, q: URLSearchParams, limit: number, offset: number) {
    const v = new Validator()
    const scope = v.oneOf(q.get('scope') ?? 'mine', 'scope', ['mine', 'received', 'all'] as const)
    const status = q.get('status') ? v.oneOf(q.get('status'), 'status', ['pending', 'approved', 'rejected'] as const) : undefined
    v.done()
    if (scope === 'all' && user.role !== 'admin') throw forbidden('Only administrators can see every claim.')
    const { rows, total } = await this.d.repo(this.d.db).list(scope!, user.id, status, limit, offset)
    return { claims: rows, page: { limit, offset, total } }
  }

  get(user: AuthUser, id: string) {
    return this.load(id, user)
  }

  async updateMessage(user: AuthUser, id: string, body: Record<string, unknown>) {
    const claim = await this.load(id, user)
    if (claim.claimant_id !== user.id) throw forbidden('Only the person who made the claim can edit it.')
    if (claim.status !== 'pending') throw new AppError(409, 'conflict', 'A claim that was decided cannot be edited.')
    const v = new Validator()
    const message = v.text(body.message, 'message', { max: 500, multiline: true })
    v.done()
    const updated = await this.d.repo(this.d.db).updateMessage(id, message!)
    if (!updated) throw new AppError(409, 'conflict', 'A claim that was decided cannot be edited.')
    return updated
  }

  async decide(
  admin: AuthUser,
  id: string,
  body: Record<string, unknown>,
  userAccessToken: string,
  ) {
    const v = new Validator()
    const decision = v.oneOf(body.status, 'status', ['approved', 'rejected'] as const)
    v.done()
    const claim = await this.d.repo(this.d.db).find(id)
    if (!claim) throw notFound('That claim was not found.')
    if (claim.status !== 'pending') throw new AppError(409, 'conflict', 'This claim was already decided.')
    if (decision === 'approved') {
      // items-service owns the item, so it makes the change (verified -> claimed).
        await this.d.services.call('items-service', `/internal/items/${claim.item_id}/status`, {
          method: 'PATCH',
          body: { status: 'claimed', actor_id: admin.id, claim_id: claim.id },
          userAccessToken,
        })
      try {
        return await this.d.db.transaction(async (tx) => {
          const updated = await this.d.repo(tx).decide(id, decision!)
          if (!updated) throw new AppError(409, 'conflict', 'This claim was already decided.')
          await this.d.audit.record(tx, {
            actorId: admin.id,
            action: 'claim.approve',
            targetId: id,
            meta: { item_id: claim.item_id },
          })
          return updated
        })
      } catch (err) {
        console.error('claim approval transaction failed after item update', err)
        try {
          await this.d.db.transaction(async (tx) => {
            const current = await this.d.repo(tx).findForUpdate(id)
            if (current?.status !== 'pending') return
            await this.d.services.call('items-service', `/internal/items/${claim.item_id}/status`, {
              method: 'PATCH',
              body: { status: 'verified', actor_id: admin.id, claim_id: claim.id },
            })
          })
        } catch (compensationError) {
          console.error('claim approval compensation failed', compensationError)
        }
        throw err
      }
    }
    return await this.d.db.transaction(async (tx) => {
      const updated = await this.d.repo(tx).decide(id, decision!)
      if (!updated) throw new AppError(409, 'conflict', 'This claim was already decided.')
      await this.d.audit.record(tx, {
        actorId: admin.id,
        action: 'claim.reject',
        targetId: id,
        meta: { item_id: claim.item_id },
      })
      return updated
    })
  }

  async remove(user: AuthUser, id: string) {
    const claim = await this.load(id, user)
    const isAdmin = user.role === 'admin'
    if (!isAdmin && claim.claimant_id !== user.id) throw forbidden('Only the person who made the claim can cancel it.')
    if (!isAdmin && claim.status !== 'pending') throw new AppError(409, 'conflict', 'A claim that was decided cannot be cancelled.')
    await this.d.db.transaction(async (tx) => {
      await this.d.repo(tx).remove(id)
      if (isAdmin) await this.d.audit.record(tx, { actorId: user.id, action: 'claim.admin_delete', targetId: id, meta: { status: claim.status } })
    })
  }

  async closeItem(itemId: string) {
    return await this.d.db.transaction(async (tx) => {
      const rejected = await this.d.repo(tx).rejectPendingForItem(itemId)
      for (const claim of rejected) {
        await this.d.audit.record(tx, {
          actorId: null,
          action: 'claim.auto_reject',
          targetId: claim.id,
          meta: { item_id: itemId },
        })
      }
      return rejected.length
    })
  }
}

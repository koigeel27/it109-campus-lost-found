import type { Db } from '../_shared/db.ts'
import type { AuditService } from '../_shared/audit.ts'
import type { AuthUser } from '../_shared/auth.ts'
import { AppError, notFound } from '../_shared/errors.ts'
import { Validator } from '../_shared/validation.ts'
import type { ProfileRepository, AuthAdmin } from './repository.ts'

function userDbContext(user: AuthUser) {
  return {
    actorType: 'user' as const,
    userId: user.id,
    userRole: user.role,
    serviceName: 'accounts' as const,
  }
}

const serviceDbContext = {
  actorType: 'service' as const,
  serviceName: 'accounts' as const,
}

interface Deps {
  db: Db
  repo: ProfileRepository
  repoFor: (q: any) => ProfileRepository
  authAdmin: Pick<AuthAdmin, 'setRole' | 'deleteUser'>
  audit: AuditService
}

export class AccountService {
  constructor(private d: Deps) {}

    async me(user: AuthUser) {
    const row = await this.d.db.transaction(
      (tx) => this.d.repoFor(tx).ensure(user.id, user.fullName),
      userDbContext(user),
    )
    return { ...row, email: user.email, role: user.role }
  }

  async updateMe(user: AuthUser, body: Record<string, unknown>) {
    const v = new Validator()
    const full_name = body.full_name === undefined ? undefined : v.text(body.full_name, 'full_name', { max: 80 })
    const notify = body.notify_claim_email === undefined ? undefined : v.boolean(body.notify_claim_email, 'notify_claim_email')
    v.done()

    if (full_name === undefined && notify === undefined) {
      throw new AppError(422, 'validation_failed', 'Send full_name or notify_claim_email.', { body: 'Nothing to update.' })
    }

    const row = await this.d.db.transaction(async (tx) => {
      const repo = this.d.repoFor(tx)
      await repo.ensure(user.id, user.fullName)
      return await repo.update(user.id, { full_name, notify_claim_email: notify })
    }, userDbContext(user))

    return { ...row, email: user.email, role: user.role }
  }

  async deleteMe(user: AuthUser) {
    await this.d.db.transaction(
      (tx) => this.d.audit.record(tx, {
        actorId: user.id,
        action: 'account.delete',
        targetId: user.id,
        meta: { self: true },
      }),
      userDbContext(user),
    )
    await this.d.authAdmin.deleteUser(user.id)
  }

    async listProfiles(admin: AuthUser, q: URLSearchParams, limit: number, offset: number) {
    const search = q.get('q')?.trim().slice(0, 100)
    const profiles = await this.d.db.transaction(
      (tx) => this.d.repoFor(tx).list(search || undefined, limit, offset),
      userDbContext(admin),
    )
    return { profiles }
  }

  async changeRole(admin: AuthUser, targetId: string, body: Record<string, unknown>) {
    const v = new Validator()
    const role = v.oneOf(body.role, 'role', ['member', 'admin'] as const)
    v.done()
    if (targetId === admin.id) throw new AppError(409, 'conflict', 'You cannot change your own role.')
    const before = await this.d.repo.find(targetId)
    if (!before) throw notFound('That account was not found.')
    await this.d.authAdmin.setRole(targetId, role!)
    const updated = await this.d.db.transaction(async (tx) => {
      const row = await this.d.repoFor(tx).setRole(targetId, role!)
      await this.d.audit.record(tx, { actorId: admin.id, action: 'account.role_change', targetId, meta: { from: before.role, to: role! } })
      return row
    })
    return updated
  }

  async deleteProfile(admin: AuthUser, targetId: string) {
    if (targetId === admin.id) throw new AppError(409, 'conflict', 'Use "Delete my account" to remove your own account.')
    const before = await this.d.repo.find(targetId)
    if (!before) throw notFound('That account was not found.')
    await this.d.db.transaction((tx) => this.d.audit.record(tx, { actorId: admin.id, action: 'account.delete', targetId, meta: { role: before.role } }))
    await this.d.authAdmin.deleteUser(targetId)
  }

  async contact(id: string) {
    const row = await this.d.repo.contact(id)
    if (!row) throw notFound('That account was not found.')
    return row
  }
}

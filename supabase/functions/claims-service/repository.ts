import type { Queryable, Row } from '../_shared/db.ts'
import { AppError } from '../_shared/errors.ts'

const COLS = 'id, item_id, item_title, item_owner_id, claimant_id, claimant_name, message, status, created_at, updated_at'

export interface ClaimStore {
  insert(c: { item_id: string; item_title: string; item_owner_id: string; claimant_id: string; claimant_name: string; message: string }): Promise<Row>
  find(id: string): Promise<Row | null>
  findForUpdate(id: string): Promise<Row | null>
  list(scope: 'mine' | 'received' | 'all', userId: string, status: string | undefined, limit: number, offset: number): Promise<{ rows: Row[]; total: number }>
  updateMessage(id: string, message: string): Promise<Row | null>
  decide(id: string, status: 'approved' | 'rejected'): Promise<Row | null>
  remove(id: string): Promise<boolean>
  rejectPendingForItem(itemId: string): Promise<Row[]>
}

export class ClaimRepository implements ClaimStore {
  constructor(private db: Queryable) {}

  async insert(c: { item_id: string; item_title: string; item_owner_id: string; claimant_id: string; claimant_name: string; message: string }) {
    try {
      const rows = await this.db.query(
        `insert into claims.claims (item_id, item_title, item_owner_id, claimant_id, claimant_name, message)
         values ($1, $2, $3, $4, $5, $6) returning ${COLS}`,
        [c.item_id, c.item_title, c.item_owner_id, c.claimant_id, c.claimant_name, c.message],
      )
      return rows[0]
    } catch (err: any) {
      if (err?.code === '23505') throw new AppError(409, 'conflict', 'You already have a pending claim on this item.')
      throw err
    }
  }

  async find(id: string) {
    return (await this.db.query(`select ${COLS} from claims.claims where id = $1`, [id]))[0] ?? null
  }

  async findForUpdate(id: string) {
    return (await this.db.query(`select ${COLS} from claims.claims where id = $1 for update`, [id]))[0] ?? null
  }

  async list(scope: 'mine' | 'received' | 'all', userId: string, status: string | undefined, limit: number, offset: number) {
    const params: unknown[] = []
    const where: string[] = []
    if (scope === 'mine') where.push(`claimant_id = $${params.push(userId)}`)
    if (scope === 'received') where.push(`item_owner_id = $${params.push(userId)}`)
    if (status) where.push(`status = $${params.push(status)}`)
    const clause = where.length ? `where ${where.join(' and ')}` : ''
    const counted = await this.db.query<{ n: string }>(`select count(*)::text as n from claims.claims ${clause}`, [...params])
    const rows = await this.db.query(
      `select ${COLS} from claims.claims ${clause} order by created_at desc, id desc limit $${params.push(limit)} offset $${params.push(offset)}`,
      params,
    )
    return { rows, total: Number(counted[0]?.n ?? 0) }
  }

  async updateMessage(id: string, message: string) {
    const rows = await this.db.query(
      `update claims.claims set message = $2, updated_at = now() where id = $1 and status = 'pending' returning ${COLS}`,
      [id, message],
    )
    return rows[0] ?? null
  }

  async decide(id: string, status: 'approved' | 'rejected') {
    const rows = await this.db.query(
      `update claims.claims set status = $2, updated_at = now() where id = $1 and status = 'pending' returning ${COLS}`,
      [id, status],
    )
    return rows[0] ?? null
  }

  async remove(id: string) {
    return (await this.db.query(`delete from claims.claims where id = $1 returning id`, [id])).length > 0
  }

  async rejectPendingForItem(itemId: string) {
    return await this.db.query(
      `update claims.claims set status = 'rejected', updated_at = now()
       where item_id = $1 and status = 'pending'
       returning id, item_id`,
      [itemId],
    )
  }
}


import type { Queryable } from '../_shared/db.ts'
import { escapeLike } from '../_shared/validation.ts'

export const STATUSES = ['pending', 'verified', 'claimed', 'returned'] as const
export type Status = (typeof STATUSES)[number]

export interface ItemRow {
  id: string
  owner_id: string
  title: string
  type: string
  category: string
  location: string
  description: string
  status: Status
  photo_path: string | null
  created_at: string
  updated_at: string
}

export interface ListFilter {
  q?: string
  type?: string
  status?: string
  category?: string
  mine?: boolean
}

export interface Viewer {
  id: string
  isAdmin: boolean
}

const COLUMNS = 'id, owner_id, title, type, category, location, description, status, photo_path, created_at, updated_at'

// All SQL for items.items lives here. Every value is a $n parameter.
export interface ItemStore {
  list(f: ListFilter, v: Viewer, limit: number, offset: number): Promise<{ rows: ItemRow[]; total: number }>
  find(id: string): Promise<ItemRow | null>
  findForUpdate(id: string): Promise<ItemRow | null>
  insert(ownerId: string, d: { title: string; type: string; category: string; location: string; description: string }): Promise<ItemRow>
  update(id: string, d: { title: string; type: string; category: string; location: string; description: string }): Promise<ItemRow | null>
  setStatus(id: string, status: Status): Promise<ItemRow | null>
  setPhoto(id: string, path: string | null): Promise<ItemRow | null>
  remove(id: string): Promise<boolean>
  wasClaimedBy(id: string, claimId: string): Promise<boolean>
}

export class ItemRepository implements ItemStore {
  constructor(private db: Queryable) {}

  async list(f: ListFilter, v: Viewer, limit: number, offset: number) {
    const params: unknown[] = []
    const where: string[] = []
    const add = (value: unknown) => {
      params.push(value)
      return `$${params.length}`
    }

    if (!v.isAdmin) where.push(`(status <> 'pending' or owner_id = ${add(v.id)})`)
    if (f.mine) where.push(`owner_id = ${add(v.id)}`)
    if (f.type) where.push(`type = ${add(f.type)}`)
    if (f.status) where.push(`status = ${add(f.status)}`)
    if (f.category) where.push(`category = ${add(f.category)}`)

    if (f.q) {
      const p = add(`%${escapeLike(f.q)}%`)
      where.push(`(title ilike ${p} or location ilike ${p} or category ilike ${p})`)
    }

    const clause = where.length ? `where ${where.join(' and ')}` : ''

    const rows = await this.db.query<ItemRow>(
      `select ${COLUMNS} from items.items ${clause}
       order by created_at desc, id desc
       limit ${add(limit)} offset ${add(offset)}`,
      params,
    )

    const counted = await this.db.query<{ n: string }>(
      `select count(*)::text as n from items.items ${clause}`,
      params.slice(0, params.length - 2),
    )

    return { rows, total: Number(counted[0]?.n ?? 0) }
  }

  async find(id: string) {
    const rows = await this.db.query<ItemRow>(
      `select ${COLUMNS} from items.items where id = $1`,
      [id],
    )
    return rows[0] ?? null
  }

  // Must be called inside a transaction. Locks this item row until commit/rollback.
  async findForUpdate(id: string) {
    const rows = await this.db.query<ItemRow>(
      `select ${COLUMNS} from items.items where id = $1 for update`,
      [id],
    )
    return rows[0] ?? null
  }

  async insert(ownerId: string, d: {
    title: string
    type: string
    category: string
    location: string
    description: string
  }) {
    const rows = await this.db.query<ItemRow>(
      `insert into items.items (owner_id, title, type, category, location, description)
       values ($1, $2, $3, $4, $5, $6)
       returning ${COLUMNS}`,
      [ownerId, d.title, d.type, d.category, d.location, d.description],
    )
    return rows[0]
  }

  async update(id: string, d: {
    title: string
    type: string
    category: string
    location: string
    description: string
  }) {
    const rows = await this.db.query<ItemRow>(
      `update items.items
       set title = $2, type = $3, category = $4,
           location = $5, description = $6, updated_at = now()
       where id = $1 returning ${COLUMNS}`,
      [id, d.title, d.type, d.category, d.location, d.description],
    )
    return rows[0] ?? null
  }

  async setStatus(id: string, status: Status) {
    const rows = await this.db.query<ItemRow>(
      `update items.items
       set status = $2, updated_at = now()
       where id = $1 returning ${COLUMNS}`,
      [id, status],
    )
    return rows[0] ?? null
  }

  async setPhoto(id: string, path: string | null) {
    const rows = await this.db.query<ItemRow>(
      `update items.items
       set photo_path = $2, updated_at = now()
       where id = $1 returning ${COLUMNS}`,
      [id, path],
    )
    return rows[0] ?? null
  }

  async remove(id: string) {
    const rows = await this.db.query(
      `delete from items.items where id = $1 returning id`,
      [id],
    )
    return rows.length > 0
  }

  async wasClaimedBy(id: string, claimId: string) {
    const rows = await this.db.query<{ matched: boolean }>(
      `select exists (
         select 1 from items.audit_log
         where target_id = $1
           and action = 'item.status_change'
           and meta ->> 'claim_id' = $2
           and meta ->> 'to' = 'claimed'
       ) as matched`,
      [id, claimId],
    )
    return rows[0]?.matched ?? false
  }
}

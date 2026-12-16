import type { Queryable, Row } from '../_shared/db.ts'
import { escapeLike } from '../_shared/validation.ts'

const COLS = 'id, full_name, role, notify_claim_email, created_at'

export class ProfileRepository {
  constructor(private db: Queryable) {}

  // Creates the row if the signup trigger missed it (older accounts).
  async ensure(id: string, fullName: string): Promise<Row> {
    await this.db.query(
      `insert into accounts.profiles (id, full_name) values ($1, $2) on conflict (id) do nothing`,
      [id, fullName],
    )
    return (await this.db.query(`select ${COLS} from accounts.profiles where id = $1`, [id]))[0]
  }

  async find(id: string): Promise<Row | null> {
    return (await this.db.query(`select ${COLS} from accounts.profiles where id = $1`, [id]))[0] ?? null
  }

  async update(id: string, fields: { full_name?: string; notify_claim_email?: boolean }): Promise<Row | null> {
    const rows = await this.db.query(
      `update accounts.profiles set
         full_name = coalesce($2, full_name),
         notify_claim_email = coalesce($3, notify_claim_email)
       where id = $1 returning ${COLS}`,
      [id, fields.full_name ?? null, fields.notify_claim_email ?? null],
    )
    return rows[0] ?? null
  }

  async setRole(id: string, role: string): Promise<Row | null> {
    const rows = await this.db.query(`update accounts.profiles set role = $2 where id = $1 returning ${COLS}`, [id, role])
    return rows[0] ?? null
  }

  async remove(id: string) {
    await this.db.query(`delete from accounts.profiles where id = $1`, [id])
  }

  // Admin list. The email comes from Supabase Auth's own table.
  async list(q: string | undefined, limit: number, offset: number): Promise<Row[]> {
    const params: unknown[] = []
    let where = ''
    if (q) {
      params.push(`%${escapeLike(q)}%`)
      where = `where p.full_name ilike $1 or u.email ilike $1`
    }
    params.push(limit, offset)
    return await this.db.query(
      `select p.id, p.full_name, p.role, p.created_at, u.email
       from accounts.profiles p join auth.users u on u.id = p.id ${where}
       order by p.created_at desc, p.id desc limit $${params.length - 1} offset $${params.length}`,
      params,
    )
  }

  // Used only by the internal route (service token), for the email webhook.
  async contact(id: string): Promise<Row | null> {
    const rows = await this.db.query(
      `select p.id, p.full_name, p.notify_claim_email, u.email
       from accounts.profiles p join auth.users u on u.id = p.id where p.id = $1`,
      [id],
    )
    return rows[0] ?? null
  }
}

// Admin API of Supabase Auth, used for role changes and account deletion.
// Needs the service-role key, which stays inside the Edge Function.
export class AuthAdmin {
  constructor(private base: () => string, private key: () => string, private fetcher: typeof fetch = fetch) {}
  private headers = () => ({ apikey: this.key(), Authorization: `Bearer ${this.key()}`, 'Content-Type': 'application/json' })

  async setRole(userId: string, role: 'member' | 'admin') {
    const res = await this.fetcher(`${this.base()}/auth/v1/admin/users/${userId}`, {
      method: 'PUT',
      headers: this.headers(),
      body: JSON.stringify({ app_metadata: { role } }),
    })
    if (!res.ok) throw new Error(`auth admin setRole failed: ${res.status}`)
  }

  async deleteUser(userId: string) {
    const res = await this.fetcher(`${this.base()}/auth/v1/admin/users/${userId}`, { method: 'DELETE', headers: this.headers() })
    if (!res.ok && res.status !== 404) throw new Error(`auth admin deleteUser failed: ${res.status}`)
  }
}

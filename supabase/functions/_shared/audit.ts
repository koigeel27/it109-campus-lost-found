import type { Queryable, Row } from './db.ts'

const SCHEMAS = ['accounts', 'items', 'claims'] as const
export type AuditSchema = (typeof SCHEMAS)[number]

export interface AuditEntry {
  actorId: string | null
  action: string
  targetId: string | null
  meta?: Record<string, unknown>
}

// Keys that could hold personal data or secrets are dropped, and only plain
// values (ids, statuses, numbers) are kept.
const FORBIDDEN_KEY = /token|secret|password|email|phone|message|text|key/i
export function cleanMeta(meta: Record<string, unknown> = {}) {
  const out: Record<string, string | number | boolean | null> = {}
  for (const [k, v] of Object.entries(meta)) {
    if (FORBIDDEN_KEY.test(k)) continue
    if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) {
      out[k] = typeof v === 'string' ? v.slice(0, 80) : (v as number | boolean | null)
    }
  }
  return out
}

export class AuditRepository {
  private table: string
  constructor(private db: Queryable, schema: AuditSchema) {
    if (!SCHEMAS.includes(schema)) throw new Error('Unknown audit schema')
    this.table = `${schema}.audit_log` // schema comes from the fixed list above
  }

  async insert(entry: AuditEntry) {
    await this.db.query(
      `insert into ${this.table} (actor_id, action, target_id, meta) values ($1, $2, $3, $4::jsonb)`,
      [entry.actorId, entry.action, entry.targetId, JSON.stringify(cleanMeta(entry.meta))],
    )
  }

  async list(limit: number, offset: number): Promise<Row[]> {
    return await this.db.query(
      `select id, actor_id, action, target_id, meta, created_at from ${this.table}
       order by created_at desc, id desc limit $1 offset $2`,
      [Math.min(limit, 50), offset],
    )
  }
}

// Used inside the same transaction as the change it records.
export class AuditService {
  constructor(private schema: AuditSchema) {}
  record(tx: Queryable, entry: AuditEntry) {
    return new AuditRepository(tx, this.schema).insert(entry)
  }
  list(db: Queryable, limit: number, offset: number) {
    return new AuditRepository(db, this.schema).list(limit, offset)
  }
}

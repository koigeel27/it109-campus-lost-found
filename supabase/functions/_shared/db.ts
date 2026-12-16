
import { env } from './config.ts'

export type Row = Record<string, any>

export interface Queryable {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>
}

export type ActorType = 'user' | 'service' | 'system'

export interface DbContext {
  actorType: ActorType
  userId?: string | null
  userRole?: 'member' | 'admin' | null
  serviceName?: 'accounts' | 'items' | 'claims' | 'webhook' | null
}

export interface Db extends Queryable {
  transaction<T>(
    fn: (tx: Queryable) => Promise<T>,
    context?: DbContext,
  ): Promise<T>
}

// A transaction's context must come from a verified AuthUser,
// an independently authenticated internal service, or a trusted
// system operation. Never construct it from request-body identity fields.
async function setTransactionContext(tx: Queryable, context: DbContext) {
  await tx.query(
    `select
       set_config('app.actor_type', $1, true),
       set_config('app.user_id', $2, true),
       set_config('app.user_role', $3, true),
       set_config('app.service_name', $4, true)`,
    [
      context.actorType,
      context.userId ?? '',
      context.userRole ?? '',
      context.serviceName ?? '',
    ],
  )
}

// Direct Postgres connection from the Edge Function.
// Always parameterised: values go in $1, $2 ... and never into SQL text.
export class Database implements Db {
  private sql: any

  private constructor(sql: any) {
    this.sql = sql
  }

  static async connect() {
    const { default: postgres } = await import('npm:postgres')

    return new Database(
      postgres(env('SUPABASE_DB_URL'), {
        max: 3,
        prepare: false,
        idle_timeout: 20,
      }),
    )
  }

  async query<T = Row>(text: string, params: unknown[] = []) {
    return (await this.sql.unsafe(text, params as any[])) as T[]
  }

  async transaction<T>(
    fn: (tx: Queryable) => Promise<T>,
    context?: DbContext,
  ) {
    return (await this.sql.begin(async (t: any) => {
      const tx: Queryable = {
        query: (text: string, params: unknown[] = []) =>
          t.unsafe(text, params as any[]),
      }

      if (context) {
        await setTransactionContext(tx, context)
      }

      return await fn(tx)
    })) as T
  }
}

let shared: Promise<Database> | undefined

export const getDatabase = () => (shared ??= Database.connect())

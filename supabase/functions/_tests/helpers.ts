import type { AuthUser } from '../_shared/auth.ts'
import type { Db, DbContext, Queryable } from '../_shared/db.ts'

export const member = (
  id: string,
  role: 'member' | 'admin' = 'member',
): AuthUser => ({
  id,
  email: `${id}@example.test`,
  fullName: id,
  role,
})

export const ID_A = '11111111-1111-4111-8111-111111111111'
export const ID_B = '22222222-2222-4222-8222-222222222222'
export const ID_ADMIN = '99999999-9999-4999-8999-999999999999'
export const ITEM_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

// Records transaction contexts so tests can detect missing or incorrect
// identity scoping.
export const transactionContexts: Array<DbContext | undefined> = []

export const resetTransactionContexts = () => {
  transactionContexts.length = 0
}

// A database stand-in: transactions run the callback and record context.
export const fakeDb: Db = {
  query: async () => [],
  transaction: async <T>(
    fn: (tx: Queryable) => Promise<T>,
    context?: DbContext,
  ) => {
    transactionContexts.push(context)
    return fn({ query: async () => [] })
  },
}

export const auditSpy = () => {
  const calls: any[] = []

  return {
    calls,
    record: async (_tx: unknown, entry: any) => {
      calls.push(entry)
    },
    list: async () => [],
  }
}

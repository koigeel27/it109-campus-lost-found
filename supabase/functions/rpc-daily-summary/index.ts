import { AuthService } from '../_shared/auth.ts'
import { env } from '../_shared/config.ts'
import { AppError } from '../_shared/errors.ts'
import { json, Router, type Handler } from '../_shared/http.ts'
import { RateLimiter } from '../_shared/rateLimit.ts'

const auth = new AuthService()
const limiter = new RateLimiter(30, 60_000)
const router = new Router('rpc-daily-summary')

// Calls the Postgres function public.daily_summary() through PostgREST (RPC).
// The counting happens in the database. The service-role key never leaves here.
const handler: Handler = async ({ req }) => {
  const user = await auth.authenticate(req)
  limiter.check(user.id)
  const key = env('SUPABASE_SERVICE_ROLE_KEY')
  const res = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/daily_summary`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) {
    console.error('rpc daily_summary failed', res.status, await res.text().catch(() => ''))
    throw new AppError(502, 'rpc_failed', 'The daily summary is unavailable right now.')
  }
  return json({ summary: await res.json(), source: 'postgres function public.daily_summary()' })
}
router.get('/', handler)
router.post('/', handler)

Deno.serve((req) => router.handle(req))

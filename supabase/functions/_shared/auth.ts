import { env } from './config.ts'
import { AppError, forbidden, unauthorized } from './errors.ts'
import { timingSafeEqual } from './signing.ts'

export interface AuthUser {
  id: string
  email: string
  fullName: string
  role: 'member' | 'admin'
}

// Verifies the caller by asking Supabase Auth who owns the token. An expired
// or forged token is a 401. Admin status comes from app_metadata, which users
// cannot edit (user_metadata they can, so it is never trusted for roles).
export class AuthService {
  constructor(
    private fetcher: typeof fetch = fetch,
    private settings: {
      baseUrl?: () => string
      anonKey?: () => string
    } = {},
  ) {}

  async authenticate(req: Request): Promise<AuthUser> {
    const header = req.headers.get('Authorization') ?? ''
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
    if (!token) throw unauthorized()
    let res: Response
    try {
      res = await this.fetcher(`${(this.settings.baseUrl ?? (() => env('SUPABASE_URL')))()}/auth/v1/user`, {
        headers: { apikey: (this.settings.anonKey ?? (() => env('SUPABASE_ANON_KEY')))(), Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000),
      })
    } catch {
      throw new AppError(502, 'auth_unavailable', 'Sign-in could not be checked right now. Please try again.')
    }
    if (res.status === 401 || res.status === 403) throw unauthorized('Your session has expired. Please log in again.')
    if (!res.ok) throw new AppError(502, 'auth_unavailable', 'Sign-in could not be checked right now. Please try again.')
    const user = await res.json()
    if (!user?.id) throw unauthorized()
    return {
      id: user.id,
      email: user.email ?? '',
      fullName: String(user.user_metadata?.full_name ?? '').slice(0, 80),
      role: user.app_metadata?.role === 'admin' ? 'admin' : 'member',
    }
  }

  requireAdmin(user: AuthUser) {
    if (user.role !== 'admin') throw forbidden('Only administrators can do that.')
  }

  // Internal routes (/internal/*) accept only the shared service token.
  requireService(req: Request) {
    const expected = env('SERVICE_TOKEN')
    const supplied = req.headers.get('x-service-token') ?? ''
    if (!timingSafeEqual(expected, supplied)) throw unauthorized('Service credentials are missing or invalid.')
  }
}

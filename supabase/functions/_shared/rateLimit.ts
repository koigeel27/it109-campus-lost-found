import { AppError } from './errors.ts'

// Fixed-window limiter kept in memory. It resets when the function instance
// restarts, so it slows abuse down; it is not a guarantee.
export class RateLimiter {
  private hits = new Map<string, { count: number; resetAt: number }>()
  constructor(private max: number, private windowMs: number) {}

  check(key: string, now = Date.now()) {
    if (this.hits.size > 2000) {
      for (const [k, v] of this.hits) if (v.resetAt <= now) this.hits.delete(k)
    }
    const entry = this.hits.get(key)
    if (!entry || entry.resetAt <= now) {
      this.hits.set(key, { count: 1, resetAt: now + this.windowMs })
      return
    }
    entry.count++
    if (entry.count > this.max) {
      const retry = Math.max(1, Math.ceil((entry.resetAt - now) / 1000))
      throw new AppError(429, 'rate_limited', 'Too many requests. Please wait a moment and try again.', undefined, {
        'Retry-After': String(retry),
      })
    }
  }
}

import { AppError } from './errors.ts'

const enc = new TextEncoder()

async function hmacHex(secret: string, data: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

// Header format: "t=<unix seconds>,v1=<hex hmac of "<t>.<body>">"
export async function signBody(secret: string, body: string, timestamp = Math.floor(Date.now() / 1000)) {
  if (!secret) throw new AppError(500, 'not_configured', 'The server is not configured.')
  return `t=${timestamp},v1=${await hmacHex(secret, `${timestamp}.${body}`)}`
}

// Fails closed: a missing secret, header, bad signature or old timestamp is a 401.
export async function verifySignature(
  secret: string,
  header: string | null,
  body: string,
  opts: { toleranceSeconds?: number; now?: number } = {},
) {
  if (!secret) throw new AppError(500, 'not_configured', 'The server is not configured.')
  const { toleranceSeconds = 300, now = Date.now() } = opts
  const bad = () => new AppError(401, 'invalid_signature', 'The signature is missing or invalid.')
  if (!header) throw bad()
  const parts = Object.fromEntries(header.split(',').map((p) => p.trim().split('=') as [string, string]))
  const t = Number(parts.t)
  if (!Number.isFinite(t) || !parts.v1) throw bad()
  if (Math.abs(now / 1000 - t) > toleranceSeconds) throw bad()
  const expected = await hmacHex(secret, `${t}.${body}`)
  if (!timingSafeEqual(expected, parts.v1)) throw bad()
}

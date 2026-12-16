import { AppError, errorBody } from './errors.ts'

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webhook-signature',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
}

export function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', ...extra },
  })
}

export interface Context {
  req: Request
  url: URL
  params: Record<string, string>
  query: URLSearchParams
  requestId: string
}
export type Handler = (ctx: Context) => Promise<Response> | Response

const MAX_JSON_BYTES = 64 * 1024

// Reads a small JSON object body. Rejects anything else with a friendly error.
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const length = Number(req.headers.get('content-length') ?? 0)
  if (length > MAX_JSON_BYTES) throw new AppError(413, 'too_large', 'That request is too large.')
  const text = await req.text()
  if (new TextEncoder().encode(text).byteLength > MAX_JSON_BYTES) throw new AppError(413, 'too_large', 'That request is too large.')
  if (!text.trim()) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new AppError(400, 'bad_json', 'The request body is not valid JSON.')
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new AppError(422, 'validation_failed', 'The request body must be a JSON object.')
  }
  return parsed as Record<string, unknown>
}

// Page size is capped at 50 so nobody can ask for the whole table.
export function readPage(query: URLSearchParams) {
  const limit = Math.min(Math.max(parseInt(query.get('limit') ?? '20', 10) || 20, 1), 50)
  const offset = Math.max(parseInt(query.get('offset') ?? '0', 10) || 0, 0)
  return { limit, offset }
}

interface Route {
  method: string
  parts: string[]
  handler: Handler
}

// Small router: "/items/:id/photo" style paths, 404, 405 and CORS preflight.
export class Router {
  private routes: Route[] = []
  constructor(private basePath: string) {}

  get = (path: string, h: Handler) => this.add('GET', path, h)
  post = (path: string, h: Handler) => this.add('POST', path, h)
  put = (path: string, h: Handler) => this.add('PUT', path, h)
  patch = (path: string, h: Handler) => this.add('PATCH', path, h)
  delete = (path: string, h: Handler) => this.add('DELETE', path, h)

  add(method: string, path: string, handler: Handler) {
    this.routes.push({ method, parts: split(path), handler })
    return this
  }

  private relativePath(pathname: string) {
    let path = pathname
    if (path.startsWith('/functions/v1')) path = path.slice('/functions/v1'.length)
    const base = `/${this.basePath}`
    if (path === base || path.startsWith(base + '/')) path = path.slice(base.length)
    return path || '/'
  }

  async handle(req: Request): Promise<Response> {
    const requestId = crypto.randomUUID()
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders })
      const url = new URL(req.url)
      const parts = split(this.relativePath(url.pathname))
      const allowed: string[] = []
      for (const route of this.routes) {
        const params = match(route.parts, parts)
        if (!params) continue
        if (route.method !== req.method) {
          allowed.push(route.method)
          continue
        }
        const res = await route.handler({ req, url, params, query: url.searchParams, requestId })
        res.headers.set('x-request-id', requestId)
        return res
      }
      if (allowed.length) throw new AppError(405, 'method_not_allowed', 'That method is not allowed here.', undefined, { Allow: allowed.join(', ') })
      throw new AppError(404, 'not_found', 'That route does not exist.')
    } catch (err) {
      const e = errorBody(err, requestId)
      return json(e.body, e.status, { ...e.headers, 'x-request-id': requestId })
    }
  }
}

function split(path: string) {
  return path.split('/').filter(Boolean)
}

function match(pattern: string[], actual: string[]): Record<string, string> | null {
  if (pattern.length !== actual.length) return null
  const params: Record<string, string> = {}
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i].startsWith(':')) {
      try {
        params[pattern[i].slice(1)] = decodeURIComponent(actual[i])
      } catch {
        return null
      }
    } else if (pattern[i] !== actual[i]) {
      return null
    }
  }
  return params
}

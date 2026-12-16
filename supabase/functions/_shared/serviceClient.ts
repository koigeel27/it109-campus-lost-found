import { env, functionsBase } from './config.ts'
import { AppError, badGateway } from './errors.ts'

// Service-to-service calls over HTTP. Services never read each other's tables.
export class ServiceClient {
  constructor(
    private fetcher: typeof fetch = fetch,
    private settings: {
      baseUrl?: () => string
      serviceToken?: () => string
    } = {},
  ) {}

  async call<T = any>(
    service: string,
    path: string,
    opts: { method?: string; body?: unknown; timeoutMs?: number; internal?: boolean } = {},
  ): Promise<T> {
    const { method = 'GET', body, timeoutMs = 5000, internal = true } = opts
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (internal) headers['x-service-token'] = (this.settings.serviceToken ?? (() => env('SERVICE_TOKEN')))()
    let res: Response
    try {
      const baseUrl = this.settings.baseUrl ? this.settings.baseUrl() : functionsBase()
      res = await this.fetcher(`${baseUrl}/${service}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (err) {
      console.error(`call to ${service} failed`, err)
      throw badGateway()
    }
    const data = await res.json().catch(() => null)
    if (res.ok) return data as T
    if (res.status >= 500) throw badGateway()
    const e = data?.error
    throw new AppError(res.status, e?.code ?? 'upstream_rejected', typeof e?.message === 'string' ? e.message : 'The request was rejected.', e?.details)
  }
}

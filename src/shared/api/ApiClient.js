// One class for every call to a backend service. It adds the user's token,
// applies a timeout, and turns every failure into a short, friendly message.
// Raw response bodies, SQL text and stack traces are never shown to the user.

export class ApiError extends Error {
  constructor(status, message, details = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

const GENERIC = {
  401: 'Your session has expired. Please log in again.',
  403: 'You do not have permission to do that.',
  404: 'That could not be found.',
  413: 'That request is too large.',
  429: 'Too many requests. Please wait a moment and try again.',
}

const safeText = (value) => (typeof value === 'string' && value.length > 0 && value.length <= 200 ? value : null)

export function friendlyMessage(status, body) {
  const serverMessage = safeText(body?.error?.message)
  if (status >= 500) return 'Something went wrong on our side. Please try again.'
  if (status === 409 || status === 422) return serverMessage ?? 'Please check what you entered and try again.'
  return GENERIC[status] ?? serverMessage ?? 'The request could not be completed.'
}

export class ApiClient {
  constructor({ baseUrl, getToken, apiKey, fetchImpl, timeoutMs = 15000 }) {
    this.baseUrl = baseUrl
    this.getToken = getToken
    this.apiKey = apiKey
    this.fetchImpl = fetchImpl
    this.timeoutMs = timeoutMs
  }

  buildUrl(path, query) {
    const params = new URLSearchParams()
    Object.entries(query ?? {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
    })
    const qs = params.toString()
    return `${this.baseUrl}${path}${qs ? `?${qs}` : ''}`
  }

  // Returns { status, data }. Throws ApiError for anything that is not a 2xx.
  async send(method, path, { query, body, formData, token } = {}) {
    const headers = {}
    if (this.apiKey) headers.apikey = this.apiKey
    const bearer = token ?? (this.getToken ? await this.getToken() : null)
    if (bearer) headers.Authorization = `Bearer ${bearer}`
    let payload
    if (formData) payload = formData // the browser sets the multipart boundary itself
    else if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      payload = JSON.stringify(body)
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.timeoutMs)
    let res
    try {
      res = await (this.fetchImpl ?? fetch)(this.buildUrl(path, query), { method, headers, body: payload, signal: controller.signal })
    } catch (err) {
      console.error(err)
      if (err?.name === 'AbortError') throw new ApiError(0, 'The request took too long. Please try again.')
      throw new ApiError(0, 'Could not reach the server. Check your connection and try again.')
    } finally {
      clearTimeout(timer)
    }

    let data = null
    if (res.status !== 204) {
      try {
        data = await res.json()
      } catch {
        data = null
      }
    }
    if (!res.ok) {
      console.error(`${method} ${path} -> ${res.status}`)
      throw new ApiError(res.status, friendlyMessage(res.status, data), data?.error?.details ?? null)
    }
    return { status: res.status, data }
  }

  async request(method, path, options) {
    return (await this.send(method, path, options)).data
  }
  get = (path, query) => this.request('GET', path, { query })
  post = (path, body) => this.request('POST', path, { body })
  patch = (path, body) => this.request('PATCH', path, { body })
  put = (path, options) => this.request('PUT', path, options)
  delete = (path) => this.request('DELETE', path)
}

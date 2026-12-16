import { describe, expect, it } from 'vitest'
import { ApiClient, ApiError } from './ApiClient.js'

const reply = (status, body) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body })
const client = (fetchImpl) => new ApiClient({ baseUrl: 'https://x.test/fn', getToken: async () => 'tok', fetchImpl, timeoutMs: 50 })
const fail = async (promise) => { try { await promise } catch (e) { return e } throw new Error('expected a failure') }
const quiet = async (fn) => { const o = console.error; console.error = () => {}; try { return await fn() } finally { console.error = o } }

describe('ApiClient', () => {
  it('sends the token and parses JSON', async () => {
    let seen
    const c = client(async (url, init) => { seen = { url, init }; return reply(200, { ok: 1 })() })
    expect(await c.get('/items', { q: 'a b', skip: '' })).toEqual({ ok: 1 })
    expect(seen.url).toBe('https://x.test/fn/items?q=a+b')
    expect(seen.init.headers.Authorization).toBe('Bearer tok')
  })
  it('returns the status for 204', async () => {
    const res = await client(async () => ({ ok: true, status: 204, json: async () => { throw new Error('no body') } })).send('DELETE', '/x')
    expect(res.status).toBe(204)
  })
  it('maps 401, 403, 404 and 429 to friendly text', async () => {
    for (const [status, text] of [[401, 'session has expired'], [403, 'permission'], [404, 'could not be found'], [429, 'Too many']]) {
      const e = await quiet(() => fail(client(reply(status, null)).get('/x')))
      expect(e).toBeInstanceOf(ApiError)
      expect(e.status).toBe(status)
      expect(e.message).toContain(text)
    }
  })
  it('shows the server message for 422 and keeps field details', async () => {
    const e = await quiet(() => fail(client(reply(422, { error: { message: 'Please check the fields and try again.', details: { title: 'Required' } } })).post('/x', {})))
    expect(e.message).toBe('Please check the fields and try again.')
    expect(e.details).toEqual({ title: 'Required' })
  })
  it('never exposes a raw 500 body', async () => {
    const e = await quiet(() => fail(client(reply(500, { error: { message: 'select * from items.items failed' } })).get('/x')))
    expect(e.message).not.toContain('select')
    expect(e.message).toContain('Something went wrong')
  })
  it('ignores very long or non-string server messages', async () => {
    const e = await quiet(() => fail(client(reply(409, { error: { message: 'x'.repeat(500) } })).get('/x')))
    expect(e.message.length).toBeLessThan(120)
  })
  it('turns a timeout into a friendly error', async () => {
    const slow = (_url, init) => new Promise((_res, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))))
    const e = await quiet(() => fail(client(slow).get('/x')))
    expect(e.message).toContain('took too long')
  })
  it('turns a network failure into a friendly error', async () => {
    const e = await quiet(() => fail(client(async () => { throw new TypeError('Failed to fetch') }).get('/x')))
    expect(e.message).toContain('Could not reach the server')
  })
})

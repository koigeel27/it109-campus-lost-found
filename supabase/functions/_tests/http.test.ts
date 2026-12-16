import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readJson, readPage, Router, json } from '../_shared/http.ts'
import { AppError, errorBody } from '../_shared/errors.ts'

const router = new Router('demo-service')
router.get('/things/:id', ({ params }) => json({ id: params.id }))
router.post('/things', () => json({ ok: true }, 201))
router.get('/boom', () => { throw new Error('select * from secret_table failed at line 42') })
router.get('/nope', () => { throw new AppError(403, 'forbidden', 'No.') })

const call = (method: string, path: string) => router.handle(new Request(`https://x.test/functions/v1/demo-service${path}`, { method }))

test('path params are extracted', async () => {
  const res = await call('GET', '/things/abc')
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { id: 'abc' })
})
test('unknown route is 404', async () => assert.equal((await call('GET', '/missing')).status, 404))
test('wrong method is 405 with Allow header', async () => {
  const res = await call('DELETE', '/things')
  assert.equal(res.status, 405)
  assert.equal(res.headers.get('Allow'), 'POST')
})
test('OPTIONS answers the CORS preflight', async () => {
  const res = await call('OPTIONS', '/things')
  assert.equal(res.status, 204)
  assert.ok(res.headers.get('Access-Control-Allow-Methods'))
})
test('AppError keeps its status and friendly message', async () => {
  const res = await call('GET', '/nope')
  assert.equal(res.status, 403)
  assert.equal((await res.json()).error.message, 'No.')
})
test('unexpected errors never leak SQL text or stack traces', async () => {
  const original = console.error
  console.error = () => {}
  try {
    const res = await call('GET', '/boom')
    const text = await res.text()
    assert.equal(res.status, 500)
    assert.ok(!/select|secret_table|line 42|at /i.test(text.replace('Something went wrong on our side. Please try again.', '')))
  } finally { console.error = original }
})
test('errorBody has request id', () => {
  const e = errorBody(new AppError(404, 'not_found', 'x'), 'req-1')
  assert.equal((e.body as any).error.request_id, 'req-1')
})
test('readJson rejects broken JSON, arrays and huge bodies', async () => {
  const mk = (body: string) => new Request('https://x.test', { method: 'POST', body })
  await assert.rejects(readJson(mk('{oops')), (e: any) => e.status === 400)
  await assert.rejects(readJson(mk('[1]')), (e: any) => e.status === 422)
  await assert.rejects(readJson(mk('x'.repeat(70_000))), (e: any) => e.status === 413)
  assert.deepEqual(await readJson(mk('')), {})
})
test('readJson enforces the limit in UTF-8 bytes', async () => {
  const body = JSON.stringify({ x: 'é'.repeat(35_000) })
  assert.ok(body.length < 64 * 1024)
  await assert.rejects(readJson(new Request('https://x.test', { method: 'POST', body })), (e: any) => e.status === 413)
})
test('page size is capped at 50', () => {
  assert.equal(readPage(new URLSearchParams('limit=5000')).limit, 50)
  assert.equal(readPage(new URLSearchParams('limit=-3&offset=-9')).offset, 0)
})

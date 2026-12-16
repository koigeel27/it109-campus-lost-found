import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import test from 'node:test'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const libUrl = pathToFileURL(resolve(scriptDir, 'lib.mjs')).href
const testCwd = tmpdir()

function runLib(code, url, extraEnv = {}) {
  return spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: testCwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      VITE_SUPABASE_URL: url,
      VITE_SUPABASE_ANON_KEY: 'unit-test-placeholder',
      SUPABASE_URL: '',
      SUPABASE_ANON_KEY: '',
      ...extraEnv,
    },
  })
}

test('local loopback targets are accepted without contacting Supabase', () => {
  for (const url of [
    'http://localhost:54321',
    'http://127.0.0.1:54321',
    'http://[::1]:54321',
  ]) {
    const result = runLib(`await import(${JSON.stringify(libUrl)}); console.log('guard accepted')`, url)
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /guard accepted/)
    assert.doesNotMatch(`${result.stdout}${result.stderr}`, /unit-test-placeholder/)
  }
})

test('remote and malformed targets are rejected even with ALLOW_REMOTE=1', () => {
  for (const url of [
    'https://project.supabase.co',
    'http://127.0.0.1.attacker.example:54321',
    'http://10.0.0.5:54321',
    'http://user:password@127.0.0.1:54321',
    'http://127.0.0.1:54321/functions/v1',
    'not-a-url',
  ]) {
    const result = runLib(`await import(${JSON.stringify(libUrl)})`, url, { ALLOW_REMOTE: '1' })
    assert.equal(result.status, 2, `${url}: ${result.stdout}${result.stderr}`)
    assert.match(result.stderr, /Refusing to run test scripts/)
    assert.doesNotMatch(`${result.stdout}${result.stderr}`, /unit-test-placeholder|password/)
  }
})

test('cleanup continues after failures and reports them without raw error details', () => {
  const code = `
    const { runCleanup } = await import(${JSON.stringify(libUrl)})
    const order = []
    const failures = await runCleanup([
      { label: 'first action', run: async () => {
        order.push('first')
        const error = new Error('sensitive diagnostic')
        error.status = 503
        throw error
      } },
      { label: 'second action', run: async () => order.push('second') },
    ])
    if (failures !== 1 || order.join(',') !== 'second,first') process.exitCode = 1
  `
  const result = runLib(code, 'http://127.0.0.1:54321')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stderr, /CLEANUP FAIL first action HTTP 503/)
  assert.match(result.stdout, /CLEANUP PASS second action/)
  assert.doesNotMatch(`${result.stdout}${result.stderr}`, /sensitive diagnostic|unit-test-placeholder/)
})

test('signed photo verification always targets the guarded local origin', () => {
  const code = `
    const { directPhotoObjectUrl, verifySignedPhoto } = await import(${JSON.stringify(libUrl)})
    const photoUrl = 'https://external.example/storage/v1/object/sign/item-photos/items/550e8400-e29b-41d4-a716-446655440000/photo.png?token=do-not-log'
    let fetched
    globalThis.fetch = async (url) => {
      fetched = new URL(url)
      return new Response(null, { status: 404 })
    }
    await verifySignedPhoto(photoUrl, false)
    const direct = new URL(directPhotoObjectUrl(photoUrl))
    if (fetched.origin !== 'http://127.0.0.1:54321' || direct.origin !== fetched.origin) process.exitCode = 1
  `
  const result = runLib(code, 'http://127.0.0.1:54321')
  assert.equal(result.status, 0, result.stderr)
  assert.doesNotMatch(`${result.stdout}${result.stderr}`, /external\.example|do-not-log|unit-test-placeholder/)
})

test('auth and service requests do not follow redirects', () => {
  const code = `
    const { Api, login } = await import(${JSON.stringify(libUrl)})
    const requests = []
    globalThis.fetch = async (url, options) => {
      requests.push({ origin: new URL(url).origin, redirect: options.redirect })
      return new Response(JSON.stringify({ access_token: 'unit-test-token' }), { status: 200 })
    }
    process.env.TEST_ADMIN_EMAIL = 'unit-test'
    process.env.TEST_ADMIN_PASSWORD = 'unit-test'
    await login('TEST_ADMIN')
    await new Api('items-service', 'unit-test-token').call('GET', '/health')
    if (requests.length !== 2 || requests.some((request) =>
      request.origin !== 'http://127.0.0.1:54321' || request.redirect !== 'manual'
    )) process.exitCode = 1
  `
  const result = runLib(code, 'http://127.0.0.1:54321')
  assert.equal(result.status, 0, result.stderr)
  assert.doesNotMatch(`${result.stdout}${result.stderr}`, /unit-test-token|unit-test-placeholder/)
})

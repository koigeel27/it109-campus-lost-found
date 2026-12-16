// Shared helpers for the live test scripts. Reads process settings or .env.test.local.
import { existsSync, readFileSync } from 'node:fs'

if (existsSync('.env.test.local')) {
  for (const line of readFileSync('.env.test.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
  }
}

const rawUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || ''
let target = null
try {
  if (rawUrl) target = new URL(rawUrl)
} catch {
  // Invalid and missing URLs are reported by the same fail-closed guard below.
}
const hostname = target?.hostname.toLowerCase().replace(/^\[|\]$/g, '')
const localHosts = new Set(['localhost', '127.0.0.1', '::1'])
const validTarget = target
  && ['http:', 'https:'].includes(target.protocol)
  && localHosts.has(hostname)
  && !target.username
  && !target.password
  && target.pathname === '/'
  && !target.search
  && !target.hash
console.log(`Target Supabase URL: ${target?.origin ?? '<missing or invalid>'}`)
if (!validTarget) {
  console.error('Refusing to run test scripts unless the target is a local loopback Supabase URL.')
  process.exit(2)
}
export const URL_BASE = target.origin
export const ANON = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || ''
if (!ANON) {
  console.error('Set VITE_SUPABASE_ANON_KEY or SUPABASE_ANON_KEY in the process environment or .env.test.local.')
  process.exit(2)
}

export function need(...names) {
  const missing = names.filter((n) => !process.env[n])
  if (missing.length) {
    console.error(`Set these first (process environment or .env.test.local): ${missing.join(', ')}`)
    process.exit(2)
  }
}

export async function login(prefix) {
  const res = await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: process.env[`${prefix}_EMAIL`], password: process.env[`${prefix}_PASSWORD`] }),
    redirect: 'manual',
  })
  const data = await res.json()
  if (!res.ok) throw new Error(`Login failed for ${prefix}: ${res.status}`)
  return data.access_token
}

export class Api {
  constructor(service, token) { this.base = `${URL_BASE}/functions/v1/${service}`; this.token = token }
  async call(method, path, { body, form, headers = {}, token = this.token } = {}) {
    const h = { apikey: ANON, ...headers }
    if (token) h.Authorization = `Bearer ${token}`
    let payload
    if (form) payload = form
    else if (body !== undefined) { h['Content-Type'] = 'application/json'; payload = typeof body === 'string' ? body : JSON.stringify(body) }
    const res = await fetch(this.base + path, { method, headers: h, body: payload, redirect: 'manual' })
    let data = null
    try { data = await res.json() } catch { /* 204 */ }
    return { status: res.status, data, headers: res.headers }
  }
}

export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
export const photoForm = (bytes, name = 'photo.png', type = 'image/png') => {
  const form = new FormData()
  form.append('photo', new Blob([bytes], { type }), name)
  return form
}
export const ITEM = (title = 'Smoke test item') => ({ title, type: 'lost', category: 'Test', location: 'Script', description: 'Created by a test script.' })

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isUuid(value) {
  return typeof value === 'string' && UUID.test(value)
}

export function assertStatus(response, expected) {
  if (response.status !== expected) {
    const error = new Error('Unexpected HTTP status')
    error.status = response.status
    throw error
  }
}

export function registerRecordCleanup(actions, { label, api, collection, id }) {
  actions.push({
    label,
    run: async () => {
      if (!isUuid(id)) throw new Error('Created record ID is unavailable')
      const path = `/${collection}/${encodeURIComponent(id)}`
      const removed = await api.call('DELETE', path)
      assertStatus(removed, 204)
      const check = await api.call('GET', path)
      assertStatus(check, 404)
    },
  })
}

function signedPhotoPath(photoUrl) {
  if (typeof photoUrl !== 'string') throw new Error('Signed photo URL is unavailable')
  const signed = new URL(photoUrl)
  const prefix = '/storage/v1/object/sign/item-photos/items/'
  if (!signed.pathname.startsWith(prefix) || !signed.search) {
    throw new Error('Unexpected signed photo URL')
  }
  return signed
}

export function directPhotoObjectUrl(photoUrl) {
  const signed = signedPhotoPath(photoUrl)
  const path = signed.pathname.replace('/storage/v1/object/sign/item-photos/', '/storage/v1/object/item-photos/')
  return new URL(path, `${URL_BASE}/`).toString()
}

export async function verifySignedPhoto(photoUrl, shouldExist) {
  const signed = signedPhotoPath(photoUrl)
  const localUrl = new URL(`${signed.pathname}${signed.search}`, `${URL_BASE}/`)
  const response = await fetch(localUrl, { redirect: 'manual' })
  const status = response.status
  await response.body?.cancel()
  const expected = shouldExist ? status === 200 : [400, 404].includes(status)
  if (!expected) {
    const error = new Error('Photo storage verification failed')
    error.status = status
    throw error
  }
  return status
}

export function registerPhotoCleanup(actions, { label, api, itemId, photoUrl }) {
  actions.push({
    label,
    run: async () => {
      if (!isUuid(itemId)) throw new Error('Created item ID is unavailable')
      const path = `/items/${encodeURIComponent(itemId)}`
      const removed = await api.call('DELETE', `${path}/photo`)
      assertStatus(removed, 200)
      if (removed.data?.photo_url !== null) throw new Error('Photo reference remains after cleanup')
      const check = await api.call('GET', path)
      assertStatus(check, 200)
      if (check.data?.photo_url !== null) throw new Error('Photo reference remains after cleanup')
      await verifySignedPhoto(photoUrl, false)
    },
  })
}

export async function runCleanup(actions) {
  let failures = 0
  for (const action of [...actions].reverse()) {
    try {
      await action.run()
      console.log(`CLEANUP PASS ${action.label}`)
    } catch (error) {
      failures++
      const status = Number.isInteger(error?.status) ? ` HTTP ${error.status}` : ''
      console.error(`CLEANUP FAIL ${action.label}${status}`)
    }
  }
  return failures
}

export function runner(title) {
  let pass = 0, fail = 0
  console.log(`\n${title}\n`)
  return {
    check(name, ok, detail = '') {
      ok ? pass++ : fail++
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
    },
    finish() {
      console.log(`\n${pass} passed, ${fail} failed`)
      process.exit(fail ? 1 : 0)
    },
  }
}

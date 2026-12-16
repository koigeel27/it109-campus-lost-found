import { test } from 'node:test'
import assert from 'node:assert/strict'
import { StorageClient } from '../_shared/storage.ts'

const fakeFetch = (async () => new Response(JSON.stringify({ signedURL: '/object/sign/item-photos/a.png?token=t' }), { status: 200 })) as typeof fetch

function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void>) {
  return async () => {
    const old = new Map<string, string | undefined>()

    for (const [k, v] of Object.entries(vars)) {
      old.set(k, process.env[k])

      if (v === undefined) {
        delete process.env[k]
      } else {
        process.env[k] = v
      }
    }

    try {
      await fn()
    } finally {
      for (const [k, v] of old.entries()) {
        if (v === undefined) {
          delete process.env[k]
        } else {
          process.env[k] = v
        }
      }
    }
  }
}

test('signed photo links use the public URL when one is set (local Docker)', withEnv(
  { SUPABASE_URL: 'http://kong:8000', SUPABASE_SERVICE_ROLE_KEY: 'x', PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321/' },
  async () => {
    const url = await new StorageClient('item-photos', fakeFetch).signedUrl('a.png')
    assert.equal(url, 'http://127.0.0.1:54321/storage/v1/object/sign/item-photos/a.png?token=t')
  },
))

test('without PUBLIC_SUPABASE_URL the link uses SUPABASE_URL (hosted project)', withEnv(
  { SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'x', PUBLIC_SUPABASE_URL: undefined },
  async () => {
    const url = await new StorageClient('item-photos', fakeFetch).signedUrl('a.png')
    assert.equal(url, 'https://abc.supabase.co/storage/v1/object/sign/item-photos/a.png?token=t')
  },
))

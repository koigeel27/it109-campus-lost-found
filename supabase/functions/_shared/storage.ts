import { env, envOptional } from './config.ts'
import { AppError } from './errors.ts'

// Talks to Supabase Storage with the service-role key, which exists only inside
// the Edge Function. The bucket is private; the browser only ever receives
// short-lived signed URLs.
export class StorageClient {
  constructor(private bucket: string, private fetcher: typeof fetch = fetch) {}

  private headers() {
    const key = env('SUPABASE_SERVICE_ROLE_KEY')
    return { apikey: key, Authorization: `Bearer ${key}` }
  }
  private base() {
    return `${env('SUPABASE_URL')}/storage/v1`
  }

  async upload(path: string, bytes: Uint8Array, contentType: string) {
    const res = await this.fetcher(`${this.base()}/object/${this.bucket}/${path}`, {
      method: 'POST',
      headers: { ...this.headers(), 'Content-Type': contentType, 'x-upsert': 'false' },
      body: bytes.slice().buffer,
    })
    if (!res.ok) {
      console.error('storage upload failed', res.status, await res.text().catch(() => ''))
      throw new AppError(502, 'storage_unavailable', 'The photo could not be saved. Please try again.')
    }
  }

  async remove(path: string) {
    const res = await this.fetcher(`${this.base()}/object/${this.bucket}/${path}`, { method: 'DELETE', headers: this.headers() })
    if (!res.ok && res.status !== 404) console.error('storage delete failed', res.status)
  }

  async signedUrl(path: string, expiresInSeconds = 3600): Promise<string | null> {
    try {
      const res = await this.fetcher(`${this.base()}/object/sign/${this.bucket}/${path}`, {
        method: 'POST',
        headers: { ...this.headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiresIn: expiresInSeconds }),
      })
      if (!res.ok) return null
      const data = await res.json()
      const publicBase = `${(envOptional('PUBLIC_SUPABASE_URL') || env('SUPABASE_URL')).replace(/\/+$/, '')}/storage/v1`
      return data.signedURL ? `${publicBase}${data.signedURL}` : null
    } catch (err) {
      console.error('signing photo url failed', err)
      return null
    }
  }
}

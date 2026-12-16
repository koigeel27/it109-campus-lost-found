import { test } from 'node:test'
import assert from 'node:assert/strict'
import { detectImageType, readPhoto } from '../items-service/photo.ts'
import { Image } from 'imagescript'

const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]
const jpg = [0xff, 0xd8, 0xff, 0xe0, 0, 0]
const webp = [...'RIFF'].map((c) => c.charCodeAt(0)).concat([1, 2, 3, 4], [...'WEBP'].map((c) => c.charCodeAt(0)))
const exe = [0x4d, 0x5a, 0x90, 0x00, 3, 0, 0, 0] // "MZ" header

const upload = (bytes: number[] | Uint8Array, name = 'x.png', type = 'image/png') => {
  const form = new FormData()
  form.append('photo', new File([new Uint8Array(bytes)], name, { type }))
  return new Request('https://x.test/items/1/photo', { method: 'PUT', body: form })
}
const rejects = (p: Promise<unknown>) => assert.rejects(p, (e: any) => e.status === 422)

test('PNG, JPEG and WebP are recognised by their first bytes', () => {
  assert.equal(detectImageType(new Uint8Array(png))?.ext, 'png')
  assert.equal(detectImageType(new Uint8Array(jpg))?.ext, 'jpg')
  assert.equal(detectImageType(new Uint8Array(webp))?.ext, 'webp')
})
test('an executable renamed to .png is rejected', async () => rejects(readPhoto(upload(exe, 'virus.png', 'image/png'))))
test('SVG is rejected', async () => rejects(readPhoto(upload(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'a.svg', 'image/svg+xml'))))
test('a file over 2 MB is rejected', async () => rejects(readPhoto(upload(new Uint8Array(2 * 1024 * 1024 + 1).fill(0xff, 0, 3)))))
test('valid PNG, JPEG and WebP files decode and are re-encoded', async () => {
  const image = new Image(2, 2)
  const pngBytes = await image.encodePNG()
  const jpgBytes = await image.encodeJPEG({ quality: 85 })
  const webpBytes = await image.encodeWebP({ quality: 85 })
  const pngResult = await readPhoto(upload(pngBytes, 'photo.png', 'image/png'))
  const jpgResult = await readPhoto(upload(jpgBytes, 'photo.jpg', 'image/jpeg'))
  const webpResult = await readPhoto(upload(webpBytes, 'photo.webp', 'image/webp'))
  assert.equal(pngResult.type.ext, 'png')
  assert.equal(jpgResult.type.ext, 'jpg')
  assert.equal(webpResult.type.ext, 'webp')
  assert.equal(detectImageType(pngResult.bytes)?.ext, 'png')
  assert.equal(detectImageType(jpgResult.bytes)?.ext, 'jpg')
  assert.equal(detectImageType(webpResult.bytes)?.ext, 'webp')
  assert.ok(pngResult.bytes.length > 0)
})
test('truncated and invalid signatures are rejected', async () => {
  await rejects(readPhoto(upload([0xff, 0xd8, 0xff], 'truncated.jpg', 'image/jpeg')))
  await rejects(readPhoto(upload([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'truncated.png', 'image/png')))
  await rejects(readPhoto(upload([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50], 'corrupted.webp', 'image/webp')))
})
test('incorrect MIME type is rejected', async () => {
  const image = new Image(2, 2)
  const pngBytes = await image.encodePNG()
  await rejects(readPhoto(upload(pngBytes, 'photo.png', 'image/jpeg')))
})
test('excessive dimensions are rejected', async () => {
  const image = new Image(4097, 1)
  const pngBytes = await image.encodePNG()
  await rejects(readPhoto(upload(pngBytes, 'wide.png', 'image/png')))
})
test('excessive pixel counts are rejected from an image header', async () => {
  const header = new Uint8Array([
    0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,
    0,0,0,13, 0x49,0x48,0x44,0x52,
    0x00,0x13,0x88,0x00, 0x00,0x13,0x88,0x00,
    8,6,0,0,0,0,0,0,0,
  ])
  await rejects(readPhoto(upload(header, 'bomb.png', 'image/png')))
})
test('source metadata is not preserved in sanitized JPEG bytes', async () => {
  const image = new Image(2, 2)
  const encoded = await image.encodeJPEG({
    quality: 85,
    metadata: { software: 'SourceSecretGPS', description: 'GPS-LOCATION-SECRET' },
  })
  const result = await readPhoto(upload(encoded, 'gps.jpg', 'image/jpeg'))
  const ascii = new TextDecoder().decode(result.bytes)
  assert.ok(!ascii.includes('SourceSecretGPS'))
  assert.ok(!ascii.includes('GPS-LOCATION-SECRET'))
})
test('no file or two files is rejected', async () => {
  await rejects(readPhoto(new Request('https://x.test', { method: 'PUT', body: new FormData() })))
  const form = new FormData()
  form.append('photo', new File([new Uint8Array(png)], 'a.png'))
  form.append('other', new File([new Uint8Array(png)], 'b.png'))
  await rejects(readPhoto(new Request('https://x.test', { method: 'PUT', body: form })))
})

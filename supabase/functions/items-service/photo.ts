  import { AppError } from '../_shared/errors.ts'
  import { Image } from 'imagescript'

  export const MAX_PHOTO_BYTES = 2 * 1024 * 1024
  export const BUCKET = 'item-photos'
  export const MAX_PHOTO_DIMENSION = 4096
  export const MAX_PHOTO_PIXELS = 12 * 1024 * 1024

  export type ImageType = { mime: 'image/jpeg' | 'image/png' | 'image/webp'; ext: 'jpg' | 'png' | 'webp' }

  // The type is decided by the file's first bytes (magic numbers). The file name
  // and the Content-Type header are ignored, so a renamed .exe or an SVG fails.
  export function detectImageType(b: Uint8Array): ImageType | null {
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' }
    const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
    if (b.length >= 8 && png.every((v, i) => b[i] === v)) return { mime: 'image/png', ext: 'png' }
    const ascii = (s: number, e: number) => String.fromCharCode(...b.slice(s, e))
    if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' }
    return null
  }

  const unprocessable = (message: string) => new AppError(422, 'validation_failed', message, { photo: message })

  // Pulls the single "photo" file out of a multipart request and checks it.
  export async function readPhoto(req: Request): Promise<{ bytes: Uint8Array; type: ImageType }> {
    const length = Number(req.headers.get('content-length') ?? 0)
    if (length > MAX_PHOTO_BYTES + 64 * 1024) throw unprocessable('Photo must be 2 MB or smaller.')
    if (!(req.headers.get('content-type') ?? '').toLowerCase().includes('multipart/form-data')) {
      throw unprocessable('Send the photo as a form upload.')
    }
    let form: FormData
    try {
      form = await req.formData()
    } catch {
      throw unprocessable('The upload could not be read.')
    }
    const files = [...form.entries()].filter(([, v]) => typeof v !== 'string')
    if (files.length !== 1 || files[0][0] !== 'photo') throw unprocessable('Upload exactly one file in the "photo" field.')
    const file = files[0][1] as File
    if (file.size === 0) throw unprocessable('The file is empty.')
    if (file.size > MAX_PHOTO_BYTES) throw unprocessable('Photo must be 2 MB or smaller.')
    const bytes = new Uint8Array(await file.arrayBuffer())
    const type = detectImageType(bytes)
    if (!type) throw unprocessable('Only JPEG, PNG or WebP photos are allowed.')
    if (file.type && file.type !== 'application/octet-stream' && file.type !== type.mime) {
      throw unprocessable('The selected MIME type does not match the image contents.')
    }
    return sanitizePhoto(bytes, type)
  }

  export async function sanitizePhoto(bytes: Uint8Array, detected: ImageType): Promise<{ bytes: Uint8Array; type: ImageType }> {
    try {
      const image = await Image.decode(bytes, {
        applyOrientation: true,
        applyColorProfile: true,
        maxPixels: MAX_PHOTO_PIXELS,
      })
      if (image.width < 1 || image.height < 1) throw new Error('empty dimensions')
      if (image.width > MAX_PHOTO_DIMENSION || image.height > MAX_PHOTO_DIMENSION) {
        throw unprocessable(`Photo dimensions must be ${MAX_PHOTO_DIMENSION}px or smaller per side.`)
      }
      if (image.width * image.height > MAX_PHOTO_PIXELS) {
        throw unprocessable('Photo contains too many pixels.')
      }

      let encoded: Uint8Array
      if (detected.ext === 'jpg') encoded = await image.encodeJPEG({ quality: 85, metadata: { software: null } })
      else if (detected.ext === 'webp') encoded = await image.encodeWebP({ quality: 85, metadata: { software: null } })
      else encoded = await image.encodePNG({ metadata: { software: null } })

      if (!encoded || encoded.length === 0) throw new Error('empty encoder output')
      return { bytes: encoded, type: detected }
    } catch (err) {
      if (err instanceof AppError) throw err
      throw unprocessable('The image is corrupted, truncated or could not be decoded.')
    }
  }

import { hasImageExtension, MAX_UPLOAD_BYTES, sizeLimitMessage, sniffImageType } from '@/lib/file-sniff'

/**
 * Browser-side photo preparation (Group 3):
 *  - verifies image content by magic bytes, not extension;
 *  - converts HEIC/HEIF to JPEG (native decode where the platform supports
 *    it, otherwise the zero-cost heic2any WASM decoder, lazily loaded);
 *  - re-encodes JPEG/HEIC photos through a canvas, which applies EXIF
 *    orientation and strips GPS and all other EXIF metadata;
 *  - downscales very large photos to at most 2560px on the longest side;
 *  - rejects anything still over the limit with a plain size message.
 * Non-image files (documents, audio, archives) pass through unchanged.
 */

const preparedFiles = new WeakSet<object>()
const DEFAULT_MAX_DIMENSION = 2560

async function decodeSource(blob: Blob): Promise<{ width: number; height: number; source: CanvasImageSource }> {
  try {
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' })
    return { width: bitmap.width, height: bitmap.height, source: bitmap }
  } catch {
    const url = URL.createObjectURL(blob)
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image()
        el.onload = () => resolve(el)
        el.onerror = () => reject(new Error('decode_failed'))
        el.src = url
      })
      return { width: img.naturalWidth, height: img.naturalHeight, source: img }
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

async function reencodeAsJpeg(blob: Blob, maxDimension: number): Promise<Blob> {
  const decoded = await decodeSource(blob)
  if (!decoded.width || !decoded.height) throw new Error('decode_failed')
  const scale = Math.min(1, maxDimension / Math.max(decoded.width, decoded.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(decoded.width * scale))
  canvas.height = Math.max(1, Math.round(decoded.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('decode_failed')
  ctx.drawImage(decoded.source, 0, 0, canvas.width, canvas.height)
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  if (!out) throw new Error('decode_failed')
  return out
}

/**
 * Prepare an uploaded file for storage. Throws plain Errors with
 * user-readable messages for oversized or unreadable photos.
 */
export async function prepareImageFile(
  file: File | Blob,
  options?: { maxBytes?: number; maxDimension?: number },
): Promise<File | Blob> {
  const maxBytes = options?.maxBytes ?? MAX_UPLOAD_BYTES
  const maxDimension = options?.maxDimension ?? DEFAULT_MAX_DIMENSION
  if (preparedFiles.has(file)) return file

  const name = 'name' in file ? file.name : 'photo'
  const head = new Uint8Array(await file.slice(0, 64).arrayBuffer())
  const sniffed = sniffImageType(head)
  const looksLikePhoto = sniffed !== null || hasImageExtension(name)

  if (file.size > maxBytes) {
    throw new Error(sizeLimitMessage(file.size, maxBytes, looksLikePhoto ? 'photo' : 'file'))
  }
  if (hasImageExtension(name) && !sniffed) {
    throw new Error('That photo’s contents don’t match its name. Please choose the original photo file or a JPEG/PNG copy.')
  }
  if (!sniffed) return file

  // Formats without EXIF risk (or with animation) pass through as-is;
  // JPEG and HEIC/HEIF photos are re-encoded, which applies orientation,
  // strips GPS/EXIF, and downscales.
  if (sniffed !== 'image/jpeg' && sniffed !== 'image/heic') return file

  try {
    let source: Blob = file
    if (sniffed === 'image/heic') {
      try {
        const convert = (await import('heic2any')).default
        const converted = await convert({ blob: file, toType: 'image/jpeg', quality: 0.88 })
        source = Array.isArray(converted) ? converted[0] : converted
      } catch {
        // The platform may still decode HEIC natively (Safari); if neither
        // path works, the canvas decode below throws a plain message.
        source = file
      }
    }
    const jpeg = await reencodeAsJpeg(source, maxDimension)
    if (jpeg.size > maxBytes) throw new Error(sizeLimitMessage(jpeg.size, maxBytes, 'photo'))
    const outName = name.replace(/\.(heic|heif)$/i, '.jpg')
    const out = 'name' in file
      ? new File([jpeg], outName.includes('.') ? outName : `${outName}.jpg`, { type: 'image/jpeg', lastModified: file.lastModified })
      : jpeg
    preparedFiles.add(out)
    return out
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('This photo is')) throw error
    throw new Error('We could not read that photo. Please try a JPEG or PNG copy, or send it as a ZIP.')
  }
}

/**
 * Pure file-content sniffing + size-limit wording (Group 3).
 * Shared by browser upload preparation and server routes so type checks
 * look at magic bytes, never just the filename extension.
 */

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'mif2', 'msf1', 'heif'])

function ascii(bytes: Uint8Array, offset: number, length: number) {
  let out = ''
  for (let i = 0; i < length; i++) out += String.fromCharCode(bytes[offset + i] || 0)
  return out
}

/** Detect an image type from its first bytes. Returns a MIME type or null. */
export function sniffImageType(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png'
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return 'image/webp'
  if (bytes.length >= 6 && ascii(bytes, 0, 4) === 'GIF8') return 'image/gif'
  if (bytes.length >= 12 && ascii(bytes, 4, 4) === 'ftyp') {
    const brand = ascii(bytes, 8, 4).toLowerCase()
    if (brand === 'avif' || brand === 'avis') return 'image/avif'
    if (HEIC_BRANDS.has(brand)) return 'image/heic'
  }
  return null
}

export function isHeicBrand(brand: string) {
  return HEIC_BRANDS.has(brand.toLowerCase())
}

/** "18 MB" / "2.5 MB" — matches the plain wording users see in errors. */
export function formatMegabytes(bytes: number) {
  const mb = bytes / (1024 * 1024)
  return `${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB`
}

/** Clear over-limit message, e.g. "This photo is 18 MB. The limit is 25 MB." */
export function sizeLimitMessage(bytes: number, limitBytes: number = MAX_UPLOAD_BYTES, kind: 'photo' | 'file' = 'file') {
  return `This ${kind} is ${formatMegabytes(bytes)}. The limit is ${formatMegabytes(limitBytes)}.`
}

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'heic', 'heif'])

export function hasImageExtension(filename: string) {
  const ext = filename.toLowerCase().match(/\.([a-z0-9]{1,8})$/)?.[1] || ''
  return IMAGE_EXTENSIONS.has(ext)
}

/** Sniffed MIME expected for an image filename extension (heic/heif unified). */
export function expectedImageMime(filename: string): string | null {
  const ext = filename.toLowerCase().match(/\.([a-z0-9]{1,8})$/)?.[1] || ''
  switch (ext) {
    case 'jpg':
    case 'jpeg': return 'image/jpeg'
    case 'png': return 'image/png'
    case 'webp': return 'image/webp'
    case 'gif': return 'image/gif'
    case 'avif': return 'image/avif'
    case 'heic':
    case 'heif': return 'image/heic'
    default: return null
  }
}

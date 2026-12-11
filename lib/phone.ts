// Shared contact normalisation for client folders and high-risk phone flags.
// Normalises Ghanaian phone formats to one internal key (never a link).

/** Detect if a raw string contains a Ghanaian/CGH phone number pattern. */
export function detectPhone(raw: string | null | undefined): boolean {
  const value = (raw || '').trim()
  if (!value) return false
  const digits = value.replace(/\D/g, '')
  return digits.length >= 9 && digits.startsWith('233')
}

/** Mask a phone number for display, showing only the last 4 digits. */
export function maskPhone(raw: string | null | undefined): string {
  const value = (raw || '').trim()
  if (!value) return ''
  const digits = value.replace(/\D/g, '')
  if (digits.length >= 4) {
    const visible = digits.slice(-4)
    const maskedPrefix = '*'.repeat(digits.length - 4)
    return maskedPrefix + visible
  }
  return value
}

/** Check if a normalized contact key contains a high-risk/flagged contact. */
export function containsContact(key: string): boolean {
  return key.startsWith('ph:') && key.length > 3
}

/** Normalises Ghanaian phone formats to one internal key (never a link). */
export function contactKey(raw: string | null | undefined): string {
  const value = (raw || '').trim().toLowerCase()
  if (!value) return ''
  const digits = value.replace(/\D/g, '')
  const compact = value.replace(/[\s+()-]/g, '')
  if (digits.length >= 9 && digits.length >= compact.length - 1) {
    return `ph:${digits.slice(-9)}`
  }
  return value.replace(/^@/, '')
}

// Shared contact normalisation for client folders and high-risk phone flags.
// Normalises Ghanaian phone formats to one internal key (never a link).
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

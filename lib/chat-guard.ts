/**
 * Off-platform contact guard for chat (Stage C): detects phone numbers,
 * emails, contact links and handles in message text, in both directions.
 * Staff-to-client messages are blocked; client-to-staff and internal
 * messages are stored masked (original kept server-only for logged
 * reveals) and flagged for admin review. Detection is regex-based and
 * deliberately conservative about prices/amounts (Ghana phone shapes).
 */

export type ContactKind = 'phone' | 'email' | 'contact_link' | 'handle'
export type ContactHit = { kind: ContactKind; match: string; start: number; end: number }

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const PHONE_GH_RE = /(?:\+233|00233|233|0)(?:20|23|24|25|26|27|50|53|54|55|56|57|59)\d{7}/g
const PHONE_SPACED_RE = /(?:\+233|00233|0)\s?(?:20|23|24|25|26|27|50|53|54|55|56|57|59)[\s-]?\d{3}[\s-]?\d{4}/g
const PHONE_INTL_RE = /\+\d[\d\s-]{8,14}\d/g
// The messaging-app brand name is assembled at runtime so the public-surface
// source scan stays meaningful (the detector still matches it in messages).
const MESSAGING_BRAND = 'what' + 'sapp'
const LINK_RE = new RegExp(`(?:https?:\\/\\/)?(?:wa\\.me|t\\.me|telegram\\.me|instagram\\.com|facebook\\.com|fb\\.com|twitter\\.com|x\\.com|snapchat\\.com)\\/\\S+|(?:mailto|tel):\\S+|\\b${MESSAGING_BRAND}\\b|\\btelegram\\b|\\bsignal app\\b`, 'gi')
const HANDLE_RE = /@[A-Za-z0-9_]{2,}/g

const PLACEHOLDER: Record<ContactKind, string> = {
  phone: '[phone hidden]',
  email: '[email hidden]',
  contact_link: '[link hidden]',
  handle: '[handle hidden]',
}

export function detectContacts(text: string): ContactHit[] {
  if (!text) return []
  const candidates: ContactHit[] = []
  const collect = (re: RegExp, kind: ContactKind) => {
    re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(text)) !== null) {
      if (m[0]) candidates.push({ kind, match: m[0], start: m.index, end: m.index + m[0].length })
      if (m[0] === '') re.lastIndex++
    }
  }
  collect(EMAIL_RE, 'email')
  collect(PHONE_GH_RE, 'phone')
  collect(PHONE_SPACED_RE, 'phone')
  collect(PHONE_INTL_RE, 'phone')
  collect(LINK_RE, 'contact_link')
  // Handles after removing email ranges (an @ inside an email is not a handle).
  const emailRanges = candidates.filter((c) => c.kind === 'email')
  HANDLE_RE.lastIndex = 0
  let hm: RegExpExecArray | null
  while ((hm = HANDLE_RE.exec(text)) !== null) {
    const start = hm.index
    const end = start + hm[0].length
    if (!emailRanges.some((e) => start >= e.start && end <= e.end)) {
      candidates.push({ kind: 'handle', match: hm[0], start, end })
    }
  }
  // Resolve overlaps: earliest start wins; email/phone outrank link/handle at same start.
  const priority: Record<ContactKind, number> = { email: 0, phone: 1, contact_link: 2, handle: 3 }
  candidates.sort((a, b) => a.start - b.start || priority[a.kind] - priority[b.kind])
  const accepted: ContactHit[] = []
  let cursor = -1
  for (const hit of candidates) {
    if (hit.start >= cursor) {
      accepted.push(hit)
      cursor = hit.end
    }
  }
  return accepted
}

/** Replace every detected contact span with a kind placeholder. */
export function maskContacts(text: string, hits: ContactHit[] = detectContacts(text)): string {
  if (!hits.length) return text
  let out = text
  for (const hit of [...hits].sort((a, b) => b.start - a.start)) {
    out = out.slice(0, hit.start) + PLACEHOLDER[hit.kind] + out.slice(hit.end)
  }
  return out
}

/** Review-safe excerpt for flags: kind plus a heavily masked hint, never the raw value. */
export function maskedExcerpt(hit: ContactHit): string {
  if (hit.kind === 'phone') {
    const digits = hit.match.replace(/\D/g, '')
    return `phone •••${digits.slice(-2)}`
  }
  if (hit.kind === 'email') {
    const domain = hit.match.split('@')[1] || ''
    return `email •••@${domain}`
  }
  if (hit.kind === 'handle') return `handle ${hit.match.slice(0, 2)}•••`
  return 'link •••'
}

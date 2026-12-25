/**
 * Return-address validation. Only same-site absolute paths are allowed, so a
 * crafted `redirectTo` can never send someone to another origin.
 *
 * Rejected: absolute URLs, protocol-relative (`//evil`), backslash tricks
 * (`/\evil`), control characters, and anything that does not start with `/`.
 */
export function safePath(value: string | null | undefined, fallback = '/dashboard'): string {
  if (!value || typeof value !== 'string') return fallback
  const path = value.trim()
  if (path !== value) return fallback
  if (!path.startsWith('/')) return fallback
  if (path.startsWith('//') || path.startsWith('/\\')) return fallback
  // Newlines and other control characters can smuggle a header or confuse a URL parser.
  if (/[\u0000-\u001f\u007f\\]/.test(path)) return fallback
  try {
    // Resolving against a dummy origin proves there is no embedded origin/scheme.
    const base = 'https://gemini-nexus.invalid'
    const url = new URL(path, base)
    if (url.origin !== base) return fallback
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return fallback
  }
}

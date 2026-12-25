/**
 * Email normalisation (Group 2): trim + lowercase everywhere an email is
 * saved or compared, so " User@Example.COM " and "user@example.com" are
 * the same identity everywhere in the app.
 */
export function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase().slice(0, 255) : ''
}

export function isPlausibleEmail(value: unknown): boolean {
  const email = normalizeEmail(value)
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

/** Brief contacts mix phones and emails: normalise only the email-shaped ones. */
export function normalizeContact(value: string): string {
  const trimmed = value.trim()
  return trimmed.includes('@') ? trimmed.toLowerCase() : trimmed
}

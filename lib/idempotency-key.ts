/**
 * Client-safe idempotency key generation (Group 1).
 *
 * One key per form instance: generate it when the form mounts (or when its
 * inputs materially change), reuse it on every retry of that same submit,
 * and rotate it only after a successful submit. The server stores the
 * completed response under the key for 24 hours and replays it verbatim.
 */
export function newIdempotencyKey(): string {
  const cryptoObj = globalThis.crypto as Crypto | undefined
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') return cryptoObj.randomUUID()
  const rand = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
  return `idem-${Date.now().toString(36)}-${rand}`.slice(0, 80)
}

export function idempotencyHeaders(key: string): Record<string, string> {
  return { 'Idempotency-Key': key }
}

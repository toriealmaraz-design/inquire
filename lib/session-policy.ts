/**
 * Per-session idle policy. The Owner can raise the idle timeout for specialist
 * and referral-agent tiers, but middleware runs before route handlers and must
 * not query Postgres for every request. So at sign-in/landing time the server
 * writes a short signed cookie with the chosen timeout. Middleware trusts only
 * a valid signature, and the value is capped at 7 days. A missing/invalid
 * cookie always falls back to the 30-minute default — signing can never make a
 * session longer than the Owner allowed.
 */
export const DEFAULT_IDLE_MINUTES = 30
export const MAX_IDLE_MINUTES = 7 * 24 * 60
export const POLICY_COOKIE = 'gn_policy'

export type SessionPolicy = { minutes: number; expiresAt: number }

function signingSecret(): string {
  // Dedicated secret preferred; the service-role key is already server-only and
  // high entropy, so it is a safe fallback for existing deployments.
  return process.env.SESSION_POLICY_SECRET?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || ''
}

const encoder = new TextEncoder()

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(value: string): Uint8Array | null {
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/')
    const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, '='))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return bytes
  } catch {
    return null
  }
}

async function hmacKey(): Promise<CryptoKey | null> {
  const secret = signingSecret()
  if (!secret) return null
  return crypto.subtle.importKey('raw', encoder.encode(`gn-session-policy:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

export function clampIdleMinutes(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_IDLE_MINUTES
  return Math.min(MAX_IDLE_MINUTES, Math.max(1, Math.round(value)))
}

export type IdleSettings = {
  idleTimeoutMinutes: number
  specialistIdleMinutes: number
  agentIdleMinutes: number
}

/**
 * Owner/Admin always use the configured default (30 unless the Owner changes
 * it). Specialist/agent tiers only get the longer value when they explicitly
 * chose "Stay signed in on this device".
 */
export function idleMinutesForTier(tier: 'owner' | 'admin' | 'specialist' | 'agent', settings: IdleSettings, stay: boolean): number {
  if (tier === 'specialist') return clampIdleMinutes(stay ? settings.specialistIdleMinutes : DEFAULT_IDLE_MINUTES)
  if (tier === 'agent') return clampIdleMinutes(stay ? settings.agentIdleMinutes : DEFAULT_IDLE_MINUTES)
  return clampIdleMinutes(settings.idleTimeoutMinutes)
}

/** Returns null when no signing secret is configured (caller should skip the cookie). */
export async function signPolicy(minutes: number, now = Date.now()): Promise<string | null> {
  const key = await hmacKey()
  if (!key) return null
  const safeMinutes = clampIdleMinutes(minutes)
  const payload = JSON.stringify({ m: safeMinutes, e: Math.floor((now + safeMinutes * 60_000) / 1000) })
  const data = encoder.encode(payload)
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, data))
  return `v1.${toBase64Url(data)}.${toBase64Url(signature)}`
}

/** Verifies the signature and expiry; returns minutes or null. */
export async function verifyPolicy(value: string | null | undefined, now = Date.now()): Promise<number | null> {
  if (!value || typeof value !== 'string') return null
  const key = await hmacKey()
  if (!key) return null
  const parts = value.split('.')
  if (parts.length !== 3 || parts[0] !== 'v1') return null
  const data = fromBase64Url(parts[1])
  const signature = fromBase64Url(parts[2])
  if (!data || !signature) return null
  try {
    const valid = await crypto.subtle.verify('HMAC', key, signature, data)
    if (!valid) return null
    const parsed = JSON.parse(new TextDecoder().decode(data)) as Partial<{ m: number; e: number }>
    if (!Number.isFinite(parsed.e) || !Number.isFinite(parsed.m)) return null
    if ((parsed.e as number) * 1000 <= now) return null
    return clampIdleMinutes(parsed.m as number)
  } catch {
    return null
  }
}

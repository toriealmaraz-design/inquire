import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { agentSecrets } from '@/lib/db/schema'
import { AI_PROVIDERS, type AiProviderId } from '@/lib/ai/catalog'
import { decryptSecret, encryptSecret, vaultUnlocked } from '@/lib/ai/crypto'

/**
 * Encrypted provider-key vault. Keys live in agent_secrets (server-only
 * table: no browser role can read it) under `ai:<provider>` as JSON
 * { v:1, keys:[{enc,last4}] } where enc is AES-256-GCM output (see
 * crypto.ts). Env-var keys (comma-separated pools) are the fallback and
 * are tried first. Plaintext keys never leave the server: status
 * reporting is masked to last-4 only.
 */
type VaultEntry = { enc: string; last4: string }
type VaultRow = { v?: number; keys?: VaultEntry[] }

const vaultKeyName = (provider: AiProviderId) => `ai:${provider}`
export const last4Of = (key: string) => key.trim().slice(-4)

function parseVaultRow(value: string | undefined | null): VaultEntry[] {
  if (!value) return []
  try {
    const parsed = JSON.parse(value) as VaultRow
    return Array.isArray(parsed.keys) ? parsed.keys.filter((k) => typeof k?.enc === 'string') : []
  } catch {
    return []
  }
}

async function readVaultEntries(provider: AiProviderId): Promise<VaultEntry[]> {
  try {
    const [row] = await db.select({ value: agentSecrets.value }).from(agentSecrets).where(eq(agentSecrets.key, vaultKeyName(provider))).limit(1)
    return parseVaultRow(row?.value)
  } catch {
    return []
  }
}

function envKeysFor(provider: AiProviderId): string[] {
  const info = AI_PROVIDERS.find((p) => p.id === provider)
  if (!info) return []
  const out: string[] = []
  for (const name of info.envVars) {
    const raw = process.env[name] || ''
    for (const part of raw.split(',')) {
      const key = part.trim()
      if (key && !out.includes(key)) out.push(key)
    }
  }
  return out
}

/** Plaintext keys for a provider, server-only: env pool first, then decrypted vault keys. */
export async function getProviderKeys(provider: AiProviderId): Promise<string[]> {
  const envKeys = envKeysFor(provider)
  const unlocked = vaultUnlocked()
  if (!unlocked) return envKeys
  const entries = await readVaultEntries(provider)
  const vaultKeys: string[] = []
  for (const entry of entries) {
    const plain = decryptSecret(entry.enc)
    if (plain && !envKeys.includes(plain) && !vaultKeys.includes(plain)) vaultKeys.push(plain)
  }
  return [...envKeys, ...vaultKeys]
}

export async function hasAnyProviderKey(): Promise<boolean> {
  for (const p of AI_PROVIDERS) {
    if (envKeysFor(p.id).length > 0) return true
  }
  if (!vaultUnlocked()) return false
  for (const p of AI_PROVIDERS) {
    const entries = await readVaultEntries(p.id)
    if (entries.some((e) => decryptSecret(e.enc) !== null)) return true
  }
  return false
}

export type ProviderKeyStatus = {
  provider: AiProviderId
  label: string
  keyHint: string
  envLast4s: string[]
  vaultLast4s: string[]
  /** Vault rows exist but cannot be decrypted (key missing/rotated) — re-enter them. */
  needsReentry: boolean
  unlocked: boolean
}

/** Masked status for the Agents panel (owner-only route). Never returns key material. */
export async function providerKeyStatus(): Promise<ProviderKeyStatus[]> {
  const unlocked = vaultUnlocked()
  const out: ProviderKeyStatus[] = []
  for (const p of AI_PROVIDERS) {
    const envLast4s = envKeysFor(p.id).map(last4Of)
    const entries = await readVaultEntries(p.id)
    const unreadable = entries.length > 0 && (!unlocked || entries.some((e) => decryptSecret(e.enc) === null))
    out.push({
      provider: p.id,
      label: p.label,
      keyHint: p.keyHint,
      envLast4s,
      vaultLast4s: entries.map((e) => e.last4),
      needsReentry: unreadable,
      unlocked,
    })
  }
  return out
}

export type AddKeyResult =
  | { ok: true; last4: string }
  | { ok: false; reason: 'invalid_key' | 'vault_locked' | 'db_error' | 'duplicate' }

/** Add (append) a key to a provider's vault pool. Owner-only at the route layer. */
export async function addProviderKey(provider: AiProviderId, apiKey: string): Promise<AddKeyResult> {
  const key = (apiKey || '').trim()
  if (key.length < 10 || key.length > 500 || /\s/.test(key)) return { ok: false, reason: 'invalid_key' }
  if (!vaultUnlocked()) return { ok: false, reason: 'vault_locked' }
  const enc = encryptSecret(key)
  if (!enc) return { ok: false, reason: 'vault_locked' }
  try {
    const existing = await readVaultEntries(provider)
    for (const entry of existing) {
      if (decryptSecret(entry.enc) === key) return { ok: false, reason: 'duplicate' }
    }
    const next: VaultRow = { v: 1, keys: [...existing, { enc, last4: last4Of(key) }] }
    const value = JSON.stringify(next)
    await db.insert(agentSecrets).values({ key: vaultKeyName(provider), value, updatedAt: new Date() })
      .onConflictDoUpdate({ target: agentSecrets.key, set: { value, updatedAt: new Date() } })
    return { ok: true, last4: last4Of(key) }
  } catch {
    return { ok: false, reason: 'db_error' }
  }
}

/** Remove vault keys for a provider (one by last-4, or all when omitted). Env keys are unaffected. */
export async function removeProviderKeys(provider: AiProviderId, last4?: string): Promise<{ ok: boolean; removed: number }> {
  try {
    const existing = await readVaultEntries(provider)
    const kept = last4 ? existing.filter((e) => e.last4 !== last4) : []
    const removed = existing.length - kept.length
    if (!removed) return { ok: true, removed: 0 }
    if (kept.length === 0) {
      await db.delete(agentSecrets).where(eq(agentSecrets.key, vaultKeyName(provider)))
    } else {
      const value = JSON.stringify({ v: 1, keys: kept } as VaultRow)
      await db.update(agentSecrets).set({ value, updatedAt: new Date() }).where(eq(agentSecrets.key, vaultKeyName(provider)))
    }
    return { ok: true, removed }
  } catch {
    return { ok: false, removed: 0 }
  }
}

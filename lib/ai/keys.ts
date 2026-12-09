import { pool } from '@/lib/db'
import {
  KEY_POOL_IDS,
  ROUTABLE_POOL_IDS,
  classify,
  envKeysFor,
  keyPoolEnvName,
  keyPoolLabel,
  keyPoolShort,
  type EnvKey,
  type KeyPoolId,
  type KeySlotStatus,
  type ProviderKeyStatusPublic,
} from './key-pool'

export * from './key-pool'

/**
 * Env-only AI key pools. There is no vault: keys come from comma-separated
 * environment variables, are indexed by position, and only a SHA-256
 * fingerprint is ever persisted (never the key, never a last-4).
 *
 * Slot state (enabled, status, cooldown, usage) lives in ai_key_slots so an
 * owner can pause one key without editing env vars. The table is optional:
 * if it is missing or the database is down, the gateway falls back to plain
 * env rotation and keeps state in memory for the life of the instance.
 */

type SlotState = {
  provider: KeyPoolId
  fingerprint: string
  position: number
  enabled: boolean
  status: KeySlotStatus
  cooldownUntil: number | null
  usedToday: number
  usedDay: string
  lastUsedAt: number | null
  lastCheckedAt: number | null
  lastErrorCode: string | null
}

const today = () => new Date().toISOString().slice(0, 10)

// ------------- persisted slot state -------------

const CACHE_MS = 30_000
let cache: { at: number; rows: Map<string, SlotState> } | null = null
let disabledUntil = 0

const rowKey = (provider: string, fingerprint: string) => `${provider}:${fingerprint}`

function toMs(value: unknown): number | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(String(value))
  return Number.isFinite(date.getTime()) ? date.getTime() : null
}

function toDay(value: unknown): string {
  if (!value) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return String(value).slice(0, 10)
}

async function loadState(): Promise<Map<string, SlotState>> {
  if (Date.now() < disabledUntil) return new Map()
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.rows
  const rows = new Map<string, SlotState>()
  try {
    const result = await pool.query(
      `select provider, fingerprint, position, enabled, status, cooldown_until, used_today, used_day,
              last_used_at, last_checked_at, last_error_code
         from public.ai_key_slots`
    )
    for (const raw of result.rows as Array<Record<string, unknown>>) {
      const state: SlotState = {
        provider: String(raw.provider) as KeyPoolId,
        fingerprint: String(raw.fingerprint),
        position: Number(raw.position || 0),
        enabled: raw.enabled !== false,
        status: (String(raw.status || 'unknown') as KeySlotStatus),
        cooldownUntil: toMs(raw.cooldown_until),
        usedToday: Number(raw.used_today || 0),
        usedDay: toDay(raw.used_day),
        lastUsedAt: toMs(raw.last_used_at),
        lastCheckedAt: toMs(raw.last_checked_at),
        lastErrorCode: raw.last_error_code ? String(raw.last_error_code) : null,
      }
      rows.set(rowKey(state.provider, state.fingerprint), state)
    }
    cache = { at: Date.now(), rows }
  } catch (error) {
    // Missing table (pre-migration) is expected; back off for 5 minutes.
    if ((error as { code?: string })?.code === '42P01') disabledUntil = Date.now() + 5 * 60_000
  }
  return rows
}

function stateFor(rows: Map<string, SlotState>, slot: EnvKey, provider: KeyPoolId): SlotState {
  const saved = rows.get(rowKey(provider, slot.fingerprint))
  const now = Date.now()
  const status: KeySlotStatus = saved?.status === 'rate_limited' && saved.cooldownUntil && saved.cooldownUntil <= now
    ? 'healthy'
    : saved?.status || 'unknown'
  return {
    provider,
    fingerprint: slot.fingerprint,
    position: slot.position,
    enabled: saved?.enabled ?? true,
    status,
    cooldownUntil: saved?.cooldownUntil ?? null,
    usedToday: saved?.usedDay === today() ? saved.usedToday : 0,
    usedDay: saved?.usedDay === today() ? saved.usedDay : today(),
    lastUsedAt: saved?.lastUsedAt ?? null,
    lastCheckedAt: saved?.lastCheckedAt ?? null,
    lastErrorCode: saved?.lastErrorCode ?? null,
  }
}

async function persist(state: SlotState): Promise<void> {
  try {
    await pool.query(
      `insert into public.ai_key_slots
         (provider, fingerprint, position, enabled, status, cooldown_until, used_today, used_day,
          last_used_at, last_checked_at, last_error_code, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())
       on conflict (provider, fingerprint) do update set
         position = excluded.position,
         enabled = excluded.enabled,
         status = excluded.status,
         cooldown_until = excluded.cooldown_until,
         used_today = excluded.used_today,
         used_day = excluded.used_day,
         last_used_at = coalesce(excluded.last_used_at, public.ai_key_slots.last_used_at),
         last_checked_at = coalesce(excluded.last_checked_at, public.ai_key_slots.last_checked_at),
         last_error_code = excluded.last_error_code,
         updated_at = now()`,
      [
        state.provider,
        state.fingerprint,
        state.position,
        state.enabled,
        state.status,
        state.cooldownUntil ? new Date(state.cooldownUntil) : null,
        state.usedToday,
        state.usedDay,
        state.lastUsedAt ? new Date(state.lastUsedAt) : null,
        state.lastCheckedAt ? new Date(state.lastCheckedAt) : null,
        state.lastErrorCode,
      ]
    )
    if (cache) cache.rows.set(rowKey(state.provider, state.fingerprint), state)
  } catch (error) {
    if ((error as { code?: string })?.code === '42P01') disabledUntil = Date.now() + 5 * 60_000
    else console.error('AI slot state write failed')
  }
}

// ------------- public resolution -------------

async function slotsFor(provider: KeyPoolId): Promise<Array<EnvKey & { state: SlotState }>> {
  const rows = await loadState()
  return envKeysFor(provider).map((slot) => ({ ...slot, state: stateFor(rows, slot, provider) }))
}

/** Enabled keys that are not cooling down or marked invalid, in env order. */
export async function getProviderKeys(provider: KeyPoolId): Promise<string[]> {
  if (!ROUTABLE_POOL_IDS.includes(provider as (typeof ROUTABLE_POOL_IDS)[number])) return []
  const slots = await slotsFor(provider)
  const now = Date.now()
  return slots
    .filter(({ state }) => state.enabled && state.status !== 'invalid' && !(state.cooldownUntil && state.cooldownUntil > now))
    .map(({ key }) => key)
}

/** True when at least one routable provider has a usable key. */
export async function hasAnyProviderKey(): Promise<boolean> {
  for (const provider of ROUTABLE_POOL_IDS) {
    if ((await getProviderKeys(provider)).length > 0) return true
  }
  return false
}

/** Owner-facing status. Never includes key material, last-4 or fingerprints. */
export async function providerKeyStatus(): Promise<ProviderKeyStatusPublic[]> {
  const out: ProviderKeyStatusPublic[] = []
  for (const provider of KEY_POOL_IDS) {
    const slots = await slotsFor(provider)
    out.push({
      provider,
      label: keyPoolLabel(provider),
      envVar: keyPoolEnvName(provider),
      routable: ROUTABLE_POOL_IDS.includes(provider as (typeof ROUTABLE_POOL_IDS)[number]),
      configured: slots.length,
      enabled: slots.filter(({ state }) => state.enabled).length,
      slots: slots.map(({ state }) => ({
        position: state.position,
        label: `${keyPoolShort(provider)} #${state.position + 1}`,
        enabled: state.enabled,
        status: state.status,
        cooldownUntil: state.cooldownUntil ? new Date(state.cooldownUntil).toISOString() : null,
        usedToday: state.usedToday,
        lastUsedAt: state.lastUsedAt ? new Date(state.lastUsedAt).toISOString() : null,
        lastCheckedAt: state.lastCheckedAt ? new Date(state.lastCheckedAt).toISOString() : null,
        lastErrorCode: state.lastErrorCode,
      })),
    })
  }
  return out
}

/** Enable/disable the key currently occupying a position in the env list. */
export async function setSlotEnabled(provider: KeyPoolId, position: number, enabled: boolean): Promise<boolean> {
  const slot = envKeysFor(provider).find((entry) => entry.position === position)
  if (!slot) return false
  const rows = await loadState()
  const state = stateFor(rows, slot, provider)
  state.enabled = enabled
  if (enabled) {
    state.status = 'unknown'
    state.cooldownUntil = null
  }
  await persist(state)
  return true
}

export async function recordSlotSuccess(provider: KeyPoolId, key: string): Promise<void> {
  const slot = envKeysFor(provider).find((entry) => entry.key === key)
  if (!slot) return
  const rows = await loadState()
  const state = stateFor(rows, slot, provider)
  state.status = 'healthy'
  state.cooldownUntil = null
  state.lastErrorCode = null
  state.lastUsedAt = Date.now()
  state.usedToday = state.usedDay === today() ? state.usedToday + 1 : 1
  state.usedDay = today()
  await persist(state)
}

export async function recordSlotFailure(provider: KeyPoolId, key: string, error: unknown): Promise<void> {
  const slot = envKeysFor(provider).find((entry) => entry.key === key)
  if (!slot) return
  const verdict = classify(error)
  const rows = await loadState()
  const state = stateFor(rows, slot, provider)
  state.status = verdict.outcome as KeySlotStatus
  state.cooldownUntil = verdict.cooldown ? Date.now() + verdict.cooldown : null
  state.lastErrorCode = verdict.code
  await persist(state)
}

// ------------- live checks -------------

type CheckTarget = { url: string; headers: Record<string, string> }

function checkTarget(provider: KeyPoolId, key: string): CheckTarget {
  switch (provider) {
    case 'google':
      return { url: 'https://generativelanguage.googleapis.com/v1beta/models', headers: { 'x-goog-api-key': key } }
    case 'groq':
      return { url: 'https://api.groq.com/openai/v1/models', headers: { Authorization: `Bearer ${key}` } }
    case 'cerebras':
      return { url: 'https://api.cerebras.ai/v1/models', headers: { Authorization: `Bearer ${key}` } }
    case 'mistral':
      return { url: 'https://api.mistral.ai/v1/models', headers: { Authorization: `Bearer ${key}` } }
    case 'openrouter':
      return { url: 'https://openrouter.ai/api/v1/key', headers: { Authorization: `Bearer ${key}` } }
    case 'nvidia':
      return { url: 'https://integrate.api.nvidia.com/v1/models', headers: { Authorization: `Bearer ${key}` } }
  }
}

async function checkOne(provider: KeyPoolId, key: string): Promise<{ status: KeySlotStatus; code: string | null; retryAfter: number | null }> {
  const target = checkTarget(provider, key)
  try {
    const response = await fetch(target.url, { headers: target.headers, signal: AbortSignal.timeout(8000), cache: 'no-store' })
    if (response.ok) return { status: 'healthy', code: null, retryAfter: null }
    if (response.status === 401 || response.status === 403) return { status: 'invalid', code: String(response.status), retryAfter: null }
    if (response.status === 429) return { status: 'rate_limited', code: '429', retryAfter: Number(response.headers.get('retry-after')) || null }
    return { status: 'unknown', code: String(response.status), retryAfter: null }
  } catch {
    return { status: 'unknown', code: 'network', retryAfter: null }
  }
}

/** Live auth check for owner tooling. Disabled slots are skipped. */
export async function checkProviderSlots(provider?: KeyPoolId): Promise<ProviderKeyStatusPublic[]> {
  const ids = provider ? [provider] : KEY_POOL_IDS
  for (const id of ids) {
    for (const slot of envKeysFor(id)) {
      const rows = await loadState()
      const state = stateFor(rows, slot, id)
      if (!state.enabled) continue
      const result = await checkOne(id, slot.key)
      state.status = result.status
      state.cooldownUntil = result.status === 'rate_limited'
        ? Date.now() + (result.retryAfter && result.retryAfter > 0 ? Math.min(3600, result.retryAfter) : 60) * 1000
        : null
      state.lastErrorCode = result.code
      state.lastCheckedAt = Date.now()
      await persist(state)
    }
  }
  return providerKeyStatus()
}

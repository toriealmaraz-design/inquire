import { createHash } from 'node:crypto'
import type { AiProviderId } from './catalog'

/**
 * Pure env-pool plumbing: provider metadata, comma-separated parsing and
 * error classification. No database and no framework imports, so it can be
 * unit-tested directly. The stateful gateway layer lives in ./keys.
 */

export type KeyPoolId = AiProviderId | 'cerebras'

export type KeySlotStatus = 'healthy' | 'rate_limited' | 'invalid' | 'exhausted_today' | 'unknown'

export type KeySlotPublic = {
  position: number
  label: string
  enabled: boolean
  status: KeySlotStatus
  cooldownUntil: string | null
  usedToday: number
  lastUsedAt: string | null
  lastCheckedAt: string | null
  lastErrorCode: string | null
}

export type ProviderKeyStatusPublic = {
  provider: KeyPoolId
  label: string
  envVar: string
  routable: boolean
  configured: number
  enabled: number
  slots: KeySlotPublic[]
}

type ProviderMeta = { label: string; short: string; envVar: string; aliases: string[]; routable: boolean }

const META: Record<KeyPoolId, ProviderMeta> = {
  google: { label: 'Google AI Studio', short: 'Gemini', envVar: 'GEMINI_API_KEYS', aliases: ['GEMINI_API_KEYS', 'AI_KEYS_GOOGLE', 'GOOGLE_GENERATIVE_AI_API_KEY', 'GOOGLE_API_KEY'], routable: true },
  groq: { label: 'Groq', short: 'Groq', envVar: 'GROQ_API_KEYS', aliases: ['GROQ_API_KEYS', 'AI_KEYS_GROQ', 'GROQ_API_KEY'], routable: true },
  cerebras: { label: 'Cerebras', short: 'Cerebras', envVar: 'CEREBRAS_API_KEYS', aliases: ['CEREBRAS_API_KEYS', 'CEREBRAS_API_KEY'], routable: false },
  mistral: { label: 'Mistral', short: 'Mistral', envVar: 'MISTRAL_API_KEYS', aliases: ['MISTRAL_API_KEYS', 'AI_KEYS_MISTRAL', 'MISTRAL_API_KEY'], routable: true },
  openrouter: { label: 'OpenRouter', short: 'OpenRouter', envVar: 'OPENROUTER_API_KEYS', aliases: ['OPENROUTER_API_KEYS', 'AI_KEYS_OPENROUTER', 'OPENROUTER_API_KEY'], routable: true },
  nvidia: { label: 'NVIDIA NIM', short: 'NVIDIA', envVar: 'NVIDIA_API_KEYS', aliases: ['NVIDIA_API_KEYS', 'AI_KEYS_NVIDIA', 'NVIDIA_API_KEY'], routable: true },
}

export const KEY_POOL_IDS: KeyPoolId[] = ['google', 'groq', 'cerebras', 'mistral', 'openrouter', 'nvidia']
export const ROUTABLE_POOL_IDS: AiProviderId[] = ['google', 'groq', 'mistral', 'openrouter', 'nvidia']

export const keyPoolEnvName = (provider: KeyPoolId) => META[provider].envVar
export const keyPoolLabel = (provider: KeyPoolId) => META[provider].label
export const keyPoolShort = (provider: KeyPoolId) => META[provider].short
export const isRoutablePool = (provider: KeyPoolId): provider is AiProviderId => META[provider].routable

function parseList(raw: string | undefined): string[] {
  const out: string[] = []
  for (const part of (raw || '').split(',')) {
    const key = part.trim()
    if (key.length < 10 || key.length > 500 || /\s/.test(key)) continue
    if (!out.includes(key)) out.push(key)
  }
  return out
}

export type EnvKey = { key: string; position: number; fingerprint: string; label: string }

export function envKeysFor(provider: KeyPoolId): EnvKey[] {
  const seen: string[] = []
  for (const name of META[provider].aliases) {
    for (const key of parseList(process.env[name])) {
      if (!seen.includes(key)) seen.push(key)
    }
  }
  const short = META[provider].short
  return seen.map((key, index) => ({
    key,
    position: index,
    fingerprint: fingerprintOf(key),
    label: `${short} #${index + 1}`,
  }))
}

export function fingerprintOf(key: string): string {
  return createHash('sha256').update(key).digest('hex').slice(0, 24)
}

export type SlotOutcome = 'success' | 'rate_limited' | 'invalid' | 'exhausted_today' | 'unknown'

export function errorStatus(error: unknown): number | null {
  const e = error as { statusCode?: number; status?: number; cause?: { status?: number }; response?: { status?: number } }
  const status = e?.statusCode ?? e?.status ?? e?.cause?.status ?? e?.response?.status
  return typeof status === 'number' ? status : null
}

function errorMessage(error: unknown): string {
  const e = error as { message?: string; cause?: { message?: string } }
  return String(e?.message || e?.cause?.message || '')
}

function retryAfterSeconds(error: unknown): number | null {
  const e = error as { headers?: Record<string, string>; response?: { headers?: { get?: (name: string) => string | null } } }
  const raw = e?.headers?.['retry-after'] ?? e?.response?.headers?.get?.('retry-after')
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? Math.min(3600, Math.round(n)) : null
}

export function classify(error: unknown): { outcome: SlotOutcome; code: string; cooldown: number } {
  const status = errorStatus(error)
  const message = errorMessage(error).toLowerCase()
  if (status === 401 || status === 403) return { outcome: 'invalid', code: String(status), cooldown: 0 }
  if (message.includes('quota') || message.includes('daily') || message.includes('exhausted')) {
    return { outcome: 'exhausted_today', code: status ? String(status) : 'quota', cooldown: 60 * 60_000 }
  }
  if (status === 429 || message.includes('rate limit') || message.includes('too many requests')) {
    return { outcome: 'rate_limited', code: '429', cooldown: (retryAfterSeconds(error) || 60) * 1000 }
  }
  return { outcome: 'unknown', code: status ? String(status) : 'network', cooldown: 15_000 }
}

/**
 * Free-tier AI provider catalog — the single source of truth for which
 * models the platform may use. Hard rule: GHS/USD 0 spend. Every model id
 * here must be on a provider's free tier; anything else is refused at
 * config-save time (sanitizeAgentConfig) and again at gateway resolution.
 * OpenRouter is the exception by construction: only `:free` ids pass.
 * Model ids are `provider/model` (provider = first segment).
 */
export type AiProviderId = 'google' | 'groq' | 'cerebras' | 'mistral' | 'openrouter' | 'nvidia'

export interface AiModelInfo {
  id: string
  label: string
}

export interface AiProviderInfo {
  id: AiProviderId
  label: string
  /** Where free keys come from, shown in the Agents panel. */
  keyHint: string
  /** Env vars (comma-separated pools allowed) read as fallback keys. */
  envVars: string[]
  /** Catalogued free-tier models (OpenRouter: representative `:free` ids). */
  freeModels: AiModelInfo[]
  defaultModel: string
}

export const AI_PROVIDERS: AiProviderInfo[] = [
  {
    id: 'google',
    label: 'Google AI Studio',
    keyHint: 'Free key from aistudio.google.com → “Get API key”.',
    envVars: ['AI_KEYS_GOOGLE', 'GOOGLE_GENERATIVE_AI_API_KEY', 'GOOGLE_API_KEY'],
    freeModels: [
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
      { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash Lite' },
      { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
      { id: 'gemini-2.0-flash-lite', label: 'Gemini 2.0 Flash Lite' },
    ],
    defaultModel: 'gemini-2.5-flash',
  },
  {
    id: 'groq',
    label: 'Groq',
    keyHint: 'Free key from console.groq.com → API Keys.',
    envVars: ['AI_KEYS_GROQ', 'GROQ_API_KEY'],
    freeModels: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile' },
      { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant' },
      { id: 'gemma2-9b-it', label: 'Gemma 2 9B' },
      { id: 'moonshotai/kimi-k2-instruct', label: 'Kimi K2 Instruct' },
    ],
    defaultModel: 'llama-3.3-70b-versatile',
  },
  {
    id: 'cerebras',
    label: 'Cerebras',
    keyHint: 'Free key from cloud.cerebras.ai → API Keys.',
    envVars: ['AI_KEYS_CEREBRAS', 'CEREBRAS_API_KEY'],
    freeModels: [
      { id: 'llama-3.3-70b', label: 'Llama 3.3 70B' },
      { id: 'llama3.1-8b', label: 'Llama 3.1 8B' },
    ],
    defaultModel: 'llama-3.3-70b',
  },
  {
    id: 'mistral',
    label: 'Mistral',
    keyHint: 'Free-tier key from console.mistral.ai (La Plateforme).',
    envVars: ['AI_KEYS_MISTRAL', 'MISTRAL_API_KEY'],
    freeModels: [
      { id: 'mistral-small-latest', label: 'Mistral Small' },
      { id: 'open-mistral-nemo', label: 'Mistral Nemo (open)' },
      { id: 'codestral-latest', label: 'Codestral' },
    ],
    defaultModel: 'mistral-small-latest',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    keyHint: 'Free key from openrouter.ai. Only models ending in “:free” are accepted.',
    envVars: ['AI_KEYS_OPENROUTER', 'OPENROUTER_API_KEY'],
    freeModels: [
      { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B (free)' },
      { id: 'google/gemini-2.0-flash-exp:free', label: 'Gemini 2.0 Flash Experimental (free)' },
      { id: 'deepseek/deepseek-chat-v3-0324:free', label: 'DeepSeek V3 (free)' },
      { id: 'mistralai/mistral-small-3.1-24b-instruct:free', label: 'Mistral Small 3.1 (free)' },
    ],
    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    keyHint: 'Free key from build.nvidia.com (select a model → “Get API Key”).',
    envVars: ['AI_KEYS_NVIDIA', 'NVIDIA_API_KEY'],
    freeModels: [
      { id: 'meta/llama-3.3-70b-instruct', label: 'Llama 3.3 70B Instruct' },
      { id: 'meta/llama-3.1-8b-instruct', label: 'Llama 3.1 8B Instruct' },
      { id: 'microsoft/phi-4-mini-instruct', label: 'Phi 4 Mini Instruct' },
    ],
    defaultModel: 'meta/llama-3.3-70b-instruct',
  },
]

export const AI_PROVIDER_IDS: AiProviderId[] = AI_PROVIDERS.map((p) => p.id)

export function providerInfo(id: string): AiProviderInfo | null {
  return AI_PROVIDERS.find((p) => p.id === id) || null
}

/** Parse `provider/model`; returns null for anything unrecognised. */
export function parseModelId(modelId: string): { provider: AiProviderId; model: string } | null {
  const trimmed = (modelId || '').trim()
  const slash = trimmed.indexOf('/')
  if (slash < 1) return null
  const provider = trimmed.slice(0, slash) as AiProviderId
  const model = trimmed.slice(slash + 1)
  if (!model || !providerInfo(provider)) return null
  return { provider, model }
}

/**
 * The zero-cost gate: a model may run only if it is a catalogued free-tier
 * model for its provider, or an OpenRouter `:free` id. Everything else
 * (paid ids, legacy gateway ids, typos) is refused.
 */
export function isFreeModel(modelId: string): boolean {
  const parsed = parseModelId(modelId)
  if (!parsed) return false
  if (parsed.provider === 'openrouter') return parsed.model.endsWith(':free')
  return providerInfo(parsed.provider)!.freeModels.some((m) => m.id === parsed.model)
}

/** Full `provider/model` id for a provider's default free model. */
export function defaultModelFor(provider: AiProviderId): string {
  return `${provider}/${providerInfo(provider)!.defaultModel}`
}

/**
 * Ordered failover chains per agent (first keyed+free candidate serves;
 * failures fall through to the next). Keys are agent ids from
 * lib/agents/shared (kept as plain strings to avoid a circular import).
 */
export const AGENT_MODEL_CHAINS: Record<string, string[]> = {
  intake: [
    'groq/llama-3.3-70b-versatile',
    'google/gemini-2.5-flash-lite',
    'openrouter/meta-llama/llama-3.3-70b-instruct:free',
    'cerebras/llama-3.3-70b',
  ],
  triage: [
    'google/gemini-2.5-flash-lite',
    'groq/llama-3.3-70b-versatile',
    'groq/llama-3.1-8b-instant',
    'openrouter/deepseek/deepseek-chat-v3-0324:free',
  ],
  copilot: [
    'google/gemini-2.5-flash',
    'groq/llama-3.3-70b-versatile',
    'cerebras/llama-3.3-70b',
    'openrouter/google/gemini-2.0-flash-exp:free',
  ],
  digest: [
    'cerebras/llama-3.3-70b',
    'groq/llama-3.3-70b-versatile',
    'google/gemini-2.5-flash-lite',
  ],
  helper: [
    'groq/llama-3.1-8b-instant',
    'google/gemini-2.5-flash-lite',
    'cerebras/llama3.1-8b',
  ],
}

export function defaultModelForAgent(agentId: string): string {
  return AGENT_MODEL_CHAINS[agentId]?.[0] || 'groq/llama-3.3-70b-versatile'
}

/** Every catalogued full model id (for pickers/datalists), OpenRouter `:free` ids included. */
export function allCatalogModelIds(): string[] {
  const out: string[] = []
  for (const p of AI_PROVIDERS) for (const m of p.freeModels) out.push(`${p.id}/${m.id}`)
  return out
}

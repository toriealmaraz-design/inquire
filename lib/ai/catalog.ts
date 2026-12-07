/**
 * Free-tier AI provider catalog — the single source of truth for which
 * models the platform may use. Hard rule: GHS/USD 0 spend. Every model id
 * here must be served free by its provider (verified against provider
 * docs/model pages, Dec 2026); anything else is refused at config-save
 * time (sanitizeAgentConfig) and again at gateway resolution.
 * OpenRouter: only `:free` ids (and its `free` router alias) pass.
 * Model ids are `provider/model` (provider = first segment).
 *
 * Availability notes (Dec 2026):
 *  - Google: gemini-2.5-flash retired for new users (routes to
 *    gemini-3.5-flash-lite); 2.0 family shut down.
 *  - Groq free plan: GPT-OSS + Qwen only (Llama models moved to paid/
 *    enterprise; Gemma/Kimi removed).
 *  - Cerebras: NO permanent free tier (trial credits + card required) —
 *    deliberately excluded.
 *  - Mistral: API "Free mode" with a shared monthly allowance.
 *  - NVIDIA: only models marked "Free Endpoint" on build.nvidia.com.
 */
export type AiProviderId = 'google' | 'groq' | 'mistral' | 'openrouter' | 'nvidia'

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
  /** Catalogued free-tier models (OpenRouter: current `:free` chat ids). */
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
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite' },
      { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite' },
      { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash' },
      { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
    ],
    defaultModel: 'gemini-3.5-flash-lite',
  },
  {
    id: 'groq',
    label: 'Groq',
    keyHint: 'Free key from console.groq.com → API Keys. Free plan limits are tight (GPT-OSS/Qwen models).',
    envVars: ['AI_KEYS_GROQ', 'GROQ_API_KEY'],
    freeModels: [
      { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B' },
      { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B' },
      { id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B' },
    ],
    defaultModel: 'openai/gpt-oss-120b',
  },
  {
    id: 'mistral',
    label: 'Mistral',
    keyHint: 'Free-mode key from console.mistral.ai (shared monthly allowance; prompts may train unless opted out).',
    envVars: ['AI_KEYS_MISTRAL', 'MISTRAL_API_KEY'],
    freeModels: [
      { id: 'mistral-small-2603', label: 'Mistral Small 4' },
      { id: 'ministral-14b-2512', label: 'Ministral 3 14B' },
      { id: 'mistral-medium-3-5', label: 'Mistral Medium 3.5' },
    ],
    defaultModel: 'mistral-small-2603',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    keyHint: 'Free key from openrouter.ai. Only models ending in “:free” (or the free router) are accepted; 50 free requests/day without purchased credits.',
    envVars: ['AI_KEYS_OPENROUTER', 'OPENROUTER_API_KEY'],
    freeModels: [
      { id: 'google/gemma-4-31b-it:free', label: 'Gemma 4 31B (free)' },
      { id: 'google/gemma-4-26b-a4b-it:free', label: 'Gemma 4 26B A4B (free)' },
      { id: 'nvidia/nemotron-3.5-lightning:free', label: 'Nemotron 3.5 Lightning (free)' },
      { id: 'scaledown/toolcall:free', label: 'ScaleDown Toolcall (free)' },
      { id: 'recursive/flint-v1.1:free', label: 'Flint 1.1 (free)' },
      { id: 'free', label: 'Free Models Router (auto-select)' },
    ],
    defaultModel: 'google/gemma-4-31b-it:free',
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    keyHint: 'Free key from build.nvidia.com (select a “Free Endpoint” model → “Get API Key”).',
    envVars: ['AI_KEYS_NVIDIA', 'NVIDIA_API_KEY'],
    freeModels: [
      { id: 'nvidia/nemotron-3.5-lightning-30b-a3b', label: 'Nemotron 3.5 Lightning 30B' },
      { id: 'nvidia/nemotron-3-ultra-550b-a55b', label: 'Nemotron 3 Ultra 550B' },
      { id: 'z-ai/glm-5.3-flash', label: 'GLM 5.3 Flash' },
      { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B' },
    ],
    defaultModel: 'nvidia/nemotron-3.5-lightning-30b-a3b',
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
 * model for its provider, or an OpenRouter `:free` id / the `free` router.
 * Everything else (paid ids, retired ids, legacy gateway ids, typos) is
 * refused.
 */
export function isFreeModel(modelId: string): boolean {
  const parsed = parseModelId(modelId)
  if (!parsed) return false
  if (parsed.provider === 'openrouter') return parsed.model === 'free' || parsed.model.endsWith(':free')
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
    'groq/openai/gpt-oss-120b',
    'google/gemini-3.5-flash-lite',
    'openrouter/google/gemma-4-26b-a4b-it:free',
    'nvidia/z-ai/glm-5.3-flash',
  ],
  triage: [
    'google/gemini-3.1-flash-lite',
    'groq/openai/gpt-oss-20b',
    'groq/openai/gpt-oss-120b',
    'openrouter/nvidia/nemotron-3.5-lightning:free',
  ],
  copilot: [
    'google/gemini-3.6-flash',
    'groq/openai/gpt-oss-120b',
    'openrouter/google/gemma-4-31b-it:free',
    'google/gemini-3.5-flash-lite',
  ],
  digest: [
    'nvidia/nvidia/nemotron-3.5-lightning-30b-a3b',
    'groq/openai/gpt-oss-20b',
    'google/gemini-3.5-flash-lite',
  ],
  helper: [
    'groq/openai/gpt-oss-20b',
    'google/gemini-3.5-flash-lite',
    'openrouter/scaledown/toolcall:free',
  ],
}

export function defaultModelForAgent(agentId: string): string {
  return AGENT_MODEL_CHAINS[agentId]?.[0] || 'groq/openai/gpt-oss-120b'
}

/** Every catalogued full model id (for pickers/datalists), OpenRouter `:free` ids included. */
export function allCatalogModelIds(): string[] {
  const out: string[] = []
  for (const p of AI_PROVIDERS) for (const m of p.freeModels) out.push(`${p.id}/${m.id}`)
  return out
}

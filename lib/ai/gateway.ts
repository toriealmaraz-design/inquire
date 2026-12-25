import { createGoogle } from '@ai-sdk/google'
import { createGroq } from '@ai-sdk/groq'
import { createMistral } from '@ai-sdk/mistral'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import { wrapLanguageModel, type LanguageModel } from 'ai'
import { AGENT_MODEL_CHAINS, allCatalogModelIds, isFreeModel, parseModelId, type AiProviderId } from '@/lib/ai/catalog'
import { fingerprintOf, getProviderKeys, hasAnyProviderKey, recordSlotFailure, recordSlotSuccess } from '@/lib/ai/keys'

export { hasAnyProviderKey }

type Candidate = { modelId: string; provider: AiProviderId; apiKey: string; model: LanguageModel }

/** Structural view of a v4 model for failover dispatch (params typed by the middleware). */
type FallbackModel = {
  doGenerate?: (options: never) => Promise<unknown>
  doStream?: (options: never) => Promise<unknown>
}

function createProviderModel(provider: AiProviderId, modelId: string, apiKey: string): LanguageModel {
  switch (provider) {
    case 'google':
      return createGoogle({ apiKey })(modelId) as unknown as LanguageModel
    case 'groq':
      return createGroq({ apiKey })(modelId) as unknown as LanguageModel
    case 'mistral':
      return createMistral({ apiKey })(modelId) as unknown as LanguageModel
    case 'openrouter':
      return createOpenAICompatible({
        name: 'openrouter',
        baseURL: 'https://openrouter.ai/api/v1',
        apiKey,
        headers: { 'X-Title': 'Gemini Nexus' },
      })(modelId) as unknown as LanguageModel
    case 'nvidia':
      return createOpenAICompatible({
        name: 'nvidia',
        baseURL: 'https://integrate.api.nvidia.com/v1',
        apiKey,
      })(modelId) as unknown as LanguageModel
  }
}

const MAX_CANDIDATES = 6

/**
 * Ordered failover candidates: the configured free model first, then the
 * agent's chain, then any other catalogued model whose provider has a key.
 * Extra keys for a provider are appended after first-key candidates for
 * every model, so one rate-limited key never blocks the run. Disabled and
 * cooling-down keys are excluded by the key layer before we get here.
 */
async function buildCandidates(agentId: string | undefined, configuredModel: string): Promise<Candidate[]> {
  const orderedIds: string[] = []
  const pushId = (id: string) => { if (id && !orderedIds.includes(id)) orderedIds.push(id) }
  if (isFreeModel(configuredModel)) pushId(configuredModel)
  for (const id of AGENT_MODEL_CHAINS[agentId || ''] || []) pushId(id)
  for (const id of allCatalogModelIds()) pushId(id)

  const keysByProvider = new Map<AiProviderId, string[]>()
  const keysFor = async (provider: AiProviderId): Promise<string[]> => {
    if (!keysByProvider.has(provider)) keysByProvider.set(provider, await getProviderKeys(provider))
    return keysByProvider.get(provider)!
  }

  const candidates: Candidate[] = []
  const seen = new Set<string>()
  const addCandidate = (fullId: string, apiKey: string) => {
    const parsed = parseModelId(fullId)
    if (!parsed) return
    // Fingerprint (not the key or its last digits) keeps this dedupe set safe.
    const dedupe = `${fullId}::${fingerprintOf(apiKey)}`
    if (seen.has(dedupe)) return
    seen.add(dedupe)
    candidates.push({ modelId: fullId, provider: parsed.provider, apiKey, model: createProviderModel(parsed.provider, parsed.model, apiKey) })
  }

  // Pass 1: first key per model, in preference order.
  for (const id of orderedIds) {
    if (candidates.length >= MAX_CANDIDATES) break
    const parsed = parseModelId(id)
    if (!parsed) continue
    const keys = await keysFor(parsed.provider)
    if (keys[0]) addCandidate(id, keys[0])
  }
  // Pass 2: spare keys for the providers already in play (key rotation/quotas).
  for (const id of orderedIds) {
    if (candidates.length >= MAX_CANDIDATES) break
    const parsed = parseModelId(id)
    if (!parsed) continue
    const keys = await keysFor(parsed.provider)
    for (const key of keys.slice(1)) {
      if (candidates.length >= MAX_CANDIDATES) break
      addCandidate(id, key)
    }
  }
  return candidates
}

export type ServedRef = { current: string }

async function noteFailure(candidate: Candidate, error: unknown) {
  await recordSlotFailure(candidate.provider, candidate.apiKey, error).catch(() => {})
}

async function noteSuccess(candidate: Candidate) {
  await recordSlotSuccess(candidate.provider, candidate.apiKey).catch(() => {})
}

/**
 * Resolve a wrapped model with cross-provider/key failover. Returns null
 * when no free model has a configured key (callers report `no_key`).
 * Non-free configured models are skipped in favour of the free chain.
 * `servedRef.current` is updated to the full model id that actually
 * answered, for run logging. Each attempt records key health so minute
 * long outages do not keep hammering an exhausted slot.
 */
export async function makeGatewayModel(
  modelId: string,
  agentId?: string,
  servedRef?: ServedRef,
): Promise<LanguageModel | null> {
  const candidates = await buildCandidates(agentId, modelId)
  if (!candidates.length) return null
  const primary = candidates[0]
  if (candidates.length === 1) {
    if (servedRef) servedRef.current = primary.modelId
    return primary.model
  }
  const fallbacks = candidates.slice(1)
  const noteServed = (candidate: Candidate) => { if (servedRef) servedRef.current = candidate.modelId }
  return wrapLanguageModel({
    model: primary.model as Exclude<LanguageModel, string>,
    middleware: {
      wrapGenerate: async ({ doGenerate, params }) => {
        try {
          const result = await doGenerate()
          noteServed(primary)
          await noteSuccess(primary)
          return result
        } catch (error) {
          await noteFailure(primary, error)
          let lastError = error
          for (const fallback of fallbacks) {
            try {
              const doGenerate = (fallback.model as FallbackModel).doGenerate
              if (!doGenerate) continue
              const result = await doGenerate(params as never)
              noteServed(fallback)
              await noteSuccess(fallback)
              return result as Awaited<ReturnType<typeof doGenerate>>
            } catch (nextError) {
              await noteFailure(fallback, nextError)
              lastError = nextError
            }
          }
          throw lastError
        }
      },
      wrapStream: async ({ doStream, params }) => {
        try {
          const result = await doStream()
          noteServed(primary)
          await noteSuccess(primary)
          return result
        } catch (error) {
          await noteFailure(primary, error)
          let lastError = error
          for (const fallback of fallbacks) {
            try {
              const doStream = (fallback.model as FallbackModel).doStream
              if (!doStream) continue
              const result = await doStream(params as never)
              noteServed(fallback)
              await noteSuccess(fallback)
              return result as Awaited<ReturnType<typeof doStream>>
            } catch (nextError) {
              await noteFailure(fallback, nextError)
              lastError = nextError
            }
          }
          throw lastError
        }
      },
    },
  })
}

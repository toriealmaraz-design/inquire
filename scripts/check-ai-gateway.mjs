#!/usr/bin/env node
/**
 * AI gateway checks (run via `npm run test:ai`, needs --experimental-strip-types
 * to import the pure TS modules directly):
 *  - free-tier catalog integrity (defaults/chains are free, OpenRouter :free only)
 *  - isFreeModel refusals (paid ids, legacy gateway ids, garbage)
 *  - env key pools: comma parsing, positions, aliases, fingerprints, error classing
 *  - source wiring (failover middleware, env-only keys, masked status, no vault)
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }

const { AI_PROVIDERS, AI_PROVIDER_IDS, AGENT_MODEL_CHAINS, allCatalogModelIds, defaultModelFor, isFreeModel } =
  await import('../lib/ai/catalog.ts')
const { envKeysFor, fingerprintOf, classify, KEY_POOL_IDS, ROUTABLE_POOL_IDS, keyPoolEnvName } =
  await import('../lib/ai/key-pool.ts')

// --- catalog integrity ---
check(AI_PROVIDERS.length === 5, `expected 5 providers (Cerebras excluded: no permanent free tier), got ${AI_PROVIDERS.length}`)
check(new Set(AI_PROVIDERS.map((p) => p.id)).size === AI_PROVIDERS.length, 'duplicate provider ids')
for (const p of AI_PROVIDERS) {
  check(p.freeModels.length > 0, `${p.id} has no catalogued free models`)
  check(isFreeModel(defaultModelFor(p.id)), `${p.id} default model is not free: ${defaultModelFor(p.id)}`)
  for (const m of p.freeModels) {
    check(isFreeModel(`${p.id}/${m.id}`), `catalogued model must pass isFreeModel: ${p.id}/${m.id}`)
    if (p.id === 'openrouter') check(m.id === 'free' || m.id.endsWith(':free'), `openrouter catalog id must be :free or the free router — ${m.id}`)
  }
}
for (const agent of ['intake', 'triage', 'copilot', 'digest', 'helper']) {
  const chain = AGENT_MODEL_CHAINS[agent]
  check(Array.isArray(chain) && chain.length > 0, `missing model chain for ${agent}`)
  if (!chain) continue
  check(new Set(chain).size === chain.length, `${agent} chain has duplicates`)
  for (const id of chain) check(isFreeModel(id), `${agent} chain contains non-free model: ${id}`)
}
check(allCatalogModelIds().every((id) => isFreeModel(id)), 'every catalogued full model id must be free')

// --- zero-cost gate ---
const FREE_YES = [
  'groq/openai/gpt-oss-120b',
  'google/gemini-3.5-flash-lite',
  'google/gemini-3.6-flash',
  'openrouter/google/gemma-4-31b-it:free',
  'openrouter/some/new-model:free',
  'openrouter/free',
  'nvidia/nvidia/nemotron-3.5-lightning-30b-a3b',
  'mistral/mistral-small-2603',
]
const FREE_NO = [
  'openai/gpt-5',
  'anthropic/claude-sonnet-4-5',
  'groq/llama-3.3-70b-versatile-extra',
  'google/gemini-2.5-flash',
  'google/gemini-2.0-flash',
  'groq/llama-3.3-70b-versatile',
  'cerebras/llama-3.3-70b',
  'nvidia/meta/llama-3.3-70b-instruct',
  'openrouter/openai/gpt-4o',
  'openrouter/meta-llama/llama-3.3-70b-instruct',
  'cerebras/llama-3.3-70b-paid',
  '',
  'nonsense',
  'unknown/model',
  '/groq/llama-3.3-70b-versatile',
]
for (const id of FREE_YES) check(isFreeModel(id) === true, `isFreeModel should accept ${id}`)
for (const id of FREE_NO) check(isFreeModel(id) === false, `isFreeModel should refuse ${id}`)

// --- env key pools ---
check(KEY_POOL_IDS.length === AI_PROVIDERS.length + 1, 'key pools must cover every provider plus Cerebras')
check(KEY_POOL_IDS.includes('cerebras'), 'Cerebras must be visible in status')
check(!ROUTABLE_POOL_IDS.includes('cerebras'), 'Cerebras must not be routed (no permanent free tier)')
check(AI_PROVIDER_IDS.every((id) => ROUTABLE_POOL_IDS.includes(id)), 'every catalogued provider must be routable')
for (const id of AI_PROVIDER_IDS) {
  const envName = keyPoolEnvName(id)
  check(/^[A-Z]+_API_KEYS$/.test(envName), `${id} env name must use the *_API_KEYS convention, got ${envName}`)
}

delete process.env.GROQ_API_KEYS
delete process.env.AI_KEYS_GROQ
delete process.env.GROQ_API_KEY
process.env.GROQ_API_KEYS = 'gsk_key_one_1234567890, gsk_key_two_1234567890 ,short,not valid key, gsk_key_one_1234567890'
const groqKeys = envKeysFor('groq')
check(groqKeys.length === 2, `comma list must parse 2 valid unique keys, got ${groqKeys.length}`)
check(groqKeys[0].position === 0 && groqKeys[0].label === 'Groq #1', 'first slot must be position 0 with label Groq #1')
check(groqKeys[1].position === 1 && groqKeys[1].label === 'Groq #2', 'second slot must be position 1 with label Groq #2')
check(groqKeys.every((s) => /^[0-9a-f]{24}$/.test(s.fingerprint)), 'fingerprints must be 24 hex chars (never key material)')

process.env.AI_KEYS_GROQ = 'gsk_legacy_alias_1234567890'
check(envKeysFor('groq').length === 3, 'legacy AI_KEYS_GROQ alias must still be read')
delete process.env.AI_KEYS_GROQ
delete process.env.GROQ_API_KEYS

const rate = classify({ statusCode: 429, headers: { 'retry-after': '30' } })
check(rate.outcome === 'rate_limited' && rate.cooldown === 30_000, '429 must rate-limit with retry-after cooldown')
check(classify({ statusCode: 401 }).outcome === 'invalid', '401 must mark a key invalid')
check(classify({ status: 403 }).outcome === 'invalid', '403 must mark a key invalid')
check(classify(new Error('daily quota exceeded')).outcome === 'exhausted_today', 'quota errors must exhaust the day')
check(classify(new Error('socket hang up')).outcome === 'unknown', 'network errors are temporary/unknown')

// --- source wiring ---
const read = (rel) => readFileSync(join(process.cwd(), rel), 'utf8')
const gateway = read('lib/ai/gateway.ts')
check(gateway.includes('wrapLanguageModel'), 'gateway must wrap models with failover middleware')
check(gateway.includes('isFreeModel(configuredModel)'), 'gateway must skip non-free configured models')
check(gateway.includes('wrapGenerate') && gateway.includes('wrapStream'), 'failover must cover generate + stream')
check(gateway.includes('recordSlotSuccess') && gateway.includes('recordSlotFailure'), 'gateway must record key health per attempt')
check(gateway.includes("from '@/lib/ai/keys'"), 'gateway must resolve keys through the env pool')
check(!existsSync(join(process.cwd(), 'lib/ai/vault.ts')), 'encrypted AI vault must be removed')
check(!existsSync(join(process.cwd(), 'lib/ai/crypto.ts')), 'AI vault crypto must be removed')

const keys = read('lib/ai/keys.ts')
check(keys.includes('ai_key_slots'), 'slot state must persist in ai_key_slots')
check(keys.includes('on conflict (provider, fingerprint)'), 'slot writes must be idempotent per fingerprint')
check(!keys.includes('last4') && !keys.includes('apiKey'), 'status/state must never carry key material')
const pool = read('lib/ai/key-pool.ts')
check(pool.includes('GEMINI_API_KEYS') && pool.includes('GROQ_API_KEYS') && pool.includes('NVIDIA_API_KEYS'), 'new *_API_KEYS env names must be wired')
check(pool.includes('createHash') && !pool.includes('decrypt'), 'pools fingerprint keys; there is no decryption path')

const shared = read('lib/agents/shared.ts')
check(shared.includes('isFreeModel(entry.model'), 'sanitizeAgentConfig must refuse non-free models')
check(shared.includes("isFreeModel(model)) return '0.000000'"), 'free models must estimate $0 cost')
check(shared.includes("from '@/lib/ai/keys'"), 'agent availability must use env-only keys')

const keyRoute = read('app/api/admin/agents/key/route.ts')
check(keyRoute.includes('providerKeyStatus'), 'key route must report masked provider status')
check(keyRoute.includes('checkProviderSlots'), 'key route must expose a live status check')
check(keyRoute.includes('setSlotEnabled'), 'key route must allow enabling/disabling a slot')
check(!keyRoute.includes('addProviderKey') && !keyRoute.includes('removeProviderKeys'), 'key route must not add/remove keys')
check(!keyRoute.includes('apiKey'), 'key route must never accept key material')
const configRoute = read('app/api/admin/agents/config/route.ts')
check(!configRoute.includes('vaultUnlocked') && !configRoute.includes('needsReentry'), 'agent config must not reference the removed vault')

const copilot = read('lib/agents/copilot.ts')
check(copilot.includes('copilotTierForUser') && copilot.includes('capCopilotTier'), 'copilot must apply tier + owner cap')
check(copilot.includes("tier !== 'read'"), 'copilot propose_action must be tier-gated')

if (failures.length) {
  console.error(`\nAI gateway checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log(`AI gateway checks passed: ${AI_PROVIDERS.length} providers, ${allCatalogModelIds().length} catalogued free models, env pool parsing/rotation and fail-closed key health verified.`)

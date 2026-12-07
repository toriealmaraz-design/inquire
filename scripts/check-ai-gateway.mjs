#!/usr/bin/env node
/**
 * AI gateway checks (run via `npm run test:ai`, needs --experimental-strip-types
 * to import the pure TS modules directly):
 *  - free-tier catalog integrity (defaults/chains are free, OpenRouter :free only)
 *  - isFreeModel refusals (paid ids, legacy gateway ids, garbage)
 *  - AES-GCM vault crypto roundtrip + wrong-key/tamper/missing-key behaviour
 *  - source wiring (failover middleware, encrypted vault, sanitize gate)
 */
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'

const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }

const { AI_PROVIDERS, AGENT_MODEL_CHAINS, allCatalogModelIds, defaultModelFor, isFreeModel } =
  await import('../lib/ai/catalog.ts')
const { encryptSecret, decryptSecret, vaultUnlocked } = await import('../lib/ai/crypto.ts')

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

// --- vault crypto ---
delete process.env.AI_ENCRYPTION_KEY
check(vaultUnlocked() === false, 'vault must report locked without AI_ENCRYPTION_KEY')
check(encryptSecret('sk-test-1234567890') === null, 'encrypt must return null when locked (needs re-entry, no crash)')
check(decryptSecret('v1.aa.bb.cc') === null, 'decrypt must return null when locked')

process.env.AI_ENCRYPTION_KEY = 'stage-test-passphrase-alpha'
const enc1 = encryptSecret('sk-secret-value-9999')
check(typeof enc1 === 'string' && enc1.startsWith('v1.'), 'encrypt must produce v1 payload')
check(!String(enc1).includes('sk-secret'), 'ciphertext must not contain plaintext')
check(decryptSecret(enc1) === 'sk-secret-value-9999', 'decrypt must roundtrip')

process.env.AI_ENCRYPTION_KEY = randomBytes(32).toString('base64')
const enc2 = encryptSecret('sk-second-key-7777')
check(decryptSecret(enc2) === 'sk-second-key-7777', 'base64 32-byte env key must roundtrip')

process.env.AI_ENCRYPTION_KEY = 'a-different-passphrase-entirely'
check(decryptSecret(enc2) === null, 'wrong encryption key must fail closed (null)')

process.env.AI_ENCRYPTION_KEY = 'stage-test-passphrase-alpha'
const tampered = `${enc1.slice(0, -3)}AAA`
check(decryptSecret(tampered) === null, 'tampered ciphertext must fail closed (null)')
check(decryptSecret('garbage') === null, 'garbage payload must fail closed (null)')
check(decryptSecret('') === null, 'empty payload must fail closed (null)')

// --- source wiring ---
const read = (rel) => readFileSync(join(process.cwd(), rel), 'utf8')
const gateway = read('lib/ai/gateway.ts')
check(gateway.includes('wrapLanguageModel'), 'gateway must wrap models with failover middleware')
check(gateway.includes('isFreeModel(configuredModel)'), 'gateway must skip non-free configured models')
check(gateway.includes('wrapGenerate') && gateway.includes('wrapStream'), 'failover must cover generate + stream')
const vault = read('lib/ai/vault.ts')
check(vault.includes('encryptSecret'), 'vault must encrypt keys at rest')
check(vault.includes('vaultKeyName'), 'vault must namespace rows per provider')
check(!vault.includes('value: apiKey') && !vault.includes('value: key'), 'vault must never store plaintext keys')
const shared = read('lib/agents/shared.ts')
check(shared.includes('isFreeModel(entry.model'), 'sanitizeAgentConfig must refuse non-free models')
check(shared.includes("isFreeModel(model)) return '0.000000'"), 'free models must estimate $0 cost')
const keyRoute = read('app/api/admin/agents/key/route.ts')
check(keyRoute.includes('providerKeyStatus'), 'key route must report masked provider status')
check(keyRoute.includes('testProviderKey'), 'key route must expose Test key')
check(!keyRoute.includes('gateway_api_key'), 'key route must not use the legacy plaintext gateway key')
const copilot = read('lib/agents/copilot.ts')
check(copilot.includes('copilotTierForUser') && copilot.includes('capCopilotTier'), 'copilot must apply tier + owner cap')
check(copilot.includes("tier !== 'read'"), 'copilot propose_action must be tier-gated')

if (failures.length) {
  console.error(`\nAI gateway checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log(`AI gateway checks passed: ${AI_PROVIDERS.length} providers, ${allCatalogModelIds().length} catalogued free models, vault crypto roundtrip + fail-closed behaviour verified.`)

#!/usr/bin/env node
/**
 * Stage S hygiene checks (`npm run test:secrets`):
 *  - env files are ignored and only .env.example is tracked
 *  - the example documents every required/known variable, with no values
 *  - secrets no longer live in the database, source, UI or logs
 *  - no vault/AI-encryption key path survives
 *  - a lightweight pattern scan finds no obvious live key material
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { execFileSync } from 'node:child_process'

const ROOT = process.cwd()
const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8')

// --- ignore rules ---
const gitignore = read('.gitignore')
for (const pattern of ['.env', '.env.local', '.env.*.local']) {
  check(gitignore.split(/\r?\n/).includes(pattern), `.gitignore must ignore ${pattern}`)
}
try {
  const tracked = execFileSync('git', ['ls-files', '--error-unmatch', '.env'], { cwd: ROOT, stdio: 'pipe' }).toString()
  check(!tracked.trim(), '.env must never be tracked')
} catch {
  // Non-zero means not tracked, which is what we want.
}

// --- example file ---
check(existsSync(join(ROOT, '.env.example')), '.env.example must exist')
const example = read('.env.example')
const requiredNames = [
  'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'DATABASE_URL', 'SUPER_ADMIN_EMAIL', 'NEXT_PUBLIC_SITE_URL',
  'CRON_SECRET', 'SUPABASE_SERVICE_ROLE_KEY', 'PAYSTACK_SECRET_KEY', 'PAYSTACK_WEBHOOK_SECRET',
  'SMTP_PASS', 'R2_SECRET_ACCESS_KEY', 'TELEGRAM_BOT_TOKEN', 'VAPID_PRIVATE_KEY',
  'GROQ_API_KEYS', 'GEMINI_API_KEYS', 'CEREBRAS_API_KEYS', 'MISTRAL_API_KEYS', 'OPENROUTER_API_KEYS', 'NVIDIA_API_KEYS',
]
for (const name of requiredNames) {
  check(new RegExp(`^${name}=`, 'm').test(example), `.env.example must list ${name}`)
}
check(!/^AI_ENCRYPTION_KEY=/m.test(example), '.env.example must not document AI_ENCRYPTION_KEY as active')
check(/# Required/.test(example) && /# Optional/.test(example), '.env.example must mark required vs optional')
const exampleValues = example.split(/\r?\n/).filter((line) => /^[A-Z0-9_]+=/.test(line) && !line.endsWith('=')).map((line) => line.split('=')[1])
check(!exampleValues.some((v) => /^sk_live_|^whsec_[A-Za-z0-9]{20,}|^AIza[0-9A-Za-z_-]{35}/.test(v)), '.env.example must contain placeholders, not live values')

// --- code no longer references the old secret stores ---
const files = []
function walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (['node_modules', '.next', '.git', 'graphify-out'].includes(entry)) continue
    const full = join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) walk(full)
    else if (/\.(ts|tsx|mjs|js|sql)$/.test(entry)) files.push(full)
  }
}
for (const dir of ['app', 'lib', 'components', 'scripts']) walk(join(ROOT, dir))
files.push(join(ROOT, 'supabase_setup.sql'), join(ROOT, 'next.config.mjs'))

const rel = (f) => relative(ROOT, f).replace(/\\/g, '/')
const ALLOWED_MENTIONS = ['scripts/check-env-secrets.mjs', 'scripts/check-ai-gateway.mjs', 'scripts/check-payments.mjs', 'supabase_setup.sql']
const offenders = (pattern) => files
  .filter((f) => pattern.test(readFileSync(f, 'utf8')) && !ALLOWED_MENTIONS.includes(rel(f)))
  .map(rel)

check(!existsSync(join(ROOT, 'lib/ai/vault.ts')), 'lib/ai/vault.ts must be deleted')
check(!existsSync(join(ROOT, 'lib/ai/crypto.ts')), 'lib/ai/crypto.ts must be deleted')
check(!existsSync(join(ROOT, 'app/api/admin/payments/keys/route.ts')), 'Paystack key route must be deleted')
check(offenders(/AI_ENCRYPTION_KEY/).length === 0, `AI_ENCRYPTION_KEY still referenced: ${offenders(/AI_ENCRYPTION_KEY/).join(', ')}`)
check(offenders(/agentSecrets|agent_secrets/).length === 0, `agent_secrets still referenced: ${offenders(/agentSecrets|agent_secrets/).join(', ')}`)
check(offenders(/telegramBotToken|telegram_bot_token/).length === 0, `telegram_bot_token still referenced: ${offenders(/telegramBotToken|telegram_bot_token/).join(', ')}`)
check(offenders(/vapidPrivateKey|vapid_private_key/).length === 0, `vapid_private_key still referenced: ${offenders(/vapidPrivateKey|vapid_private_key/).join(', ')}`)

const keyRoute = read('app/api/admin/agents/key/route.ts')
check(!/export async function (PUT|DELETE)/.test(keyRoute), 'AI key route must not add/delete keys')
check(!/apiKey/.test(keyRoute), 'AI key route must not accept key material')

const paystack = read('lib/paystack.ts')
check(!/agentSecrets|encryptSecret|decryptSecret/.test(paystack), 'Paystack must be env-only')
check(/PAYSTACK_SECRET_KEY/.test(paystack) && /PAYSTACK_WEBHOOK_SECRET/.test(paystack), 'Paystack env names must be wired')

const push = read('lib/push.ts')
check(/VAPID_PUBLIC_KEY/.test(push) && /VAPID_PRIVATE_KEY/.test(push), 'VAPID keys must come from env')
check(!/settings\.vapid/.test(push), 'VAPID must not read the settings row')

const schema = read('lib/db/schema.ts')
check(!/telegramBotToken|telegram_bot_token/.test(schema), 'settings schema must not keep telegram_bot_token')
check(!/vapidPrivateKey|vapid_private_key/.test(schema), 'settings schema must not keep vapid_private_key')
check(!/agentSecrets|agent_secrets/.test(schema), 'agent_secrets model must be removed')

const setup = read('supabase_setup.sql')
check(/create table if not exists public\.ai_key_slots/.test(setup), 'ai_key_slots table must exist in SQL')
check(/drop table if exists public\.agent_secrets/.test(setup), 'agent_secrets must be dropped')
check(/alter table public\.ticket_counters enable row level security/.test(setup), 'ticket_counters must enable RLS')
check(/alter default privileges in schema public revoke all on tables/.test(setup), 'default table grants must be revoked')
check(/drop column if exists telegram_bot_token/.test(setup) && /drop column if exists vapid_private_key/.test(setup), 'settings secret columns must be dropped')

const envCheck = read('lib/env-check.ts')
check(/missing required variables \(names only\)/.test(envCheck), 'startup guard must report names only')
check(!/slice\(|substring\(|JSON\.stringify\(process\.env/.test(envCheck), 'startup guard must not print env values')

// --- obvious live-secret patterns in tracked-ish source ---
const secretPatterns = [
  ['private key block', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['live Paystack key', /sk_live_[A-Za-z0-9]{20,}/],
  ['webhook secret', /whsec_[A-Za-z0-9]{20,}/],
  ['Google API key', /AIza[0-9A-Za-z_-]{35}/],
  ['JWT service role in source', /service_role["'\s:=]+eyJ[A-Za-z0-9_-]{20,}/],
]
for (const [label, pattern] of secretPatterns) {
  const hits = files.filter((f) => pattern.test(readFileSync(f, 'utf8'))).map(rel)
  check(hits.length === 0, `${label} pattern found in: ${hits.join(', ')}`)
}

if (failures.length) {
  console.error(`\nEnv/secret checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('Env/secret checks passed: env files ignored, example complete, database/source/UI vault-free, no live key patterns.')

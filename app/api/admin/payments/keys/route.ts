import { NextResponse } from 'next/server'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { consumeRateLimit } from '@/lib/rate-limit'
import { requireAal2 } from '@/lib/roles-admin'
import { getPaystackKeys, paystackKeyStatus, removePaystackKey, savePaystackKey, testSecretKey } from '@/lib/paystack'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type KeyKind = 'secret' | 'public' | 'webhook'
const VAULT_MAP: Record<KeyKind, 'paystack_secret_key' | 'paystack_public_key' | 'paystack_webhook_secret'> = {
  secret: 'paystack_secret_key',
  public: 'paystack_public_key',
  webhook: 'paystack_webhook_secret',
}
const PREFIXES: Record<KeyKind, string> = { secret: 'sk_', public: 'pk_', webhook: 'whsec_' }

async function ownerGate() {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed
  if (allowed.principal !== 'owner') {
    return { ok: false as const, response: NextResponse.json({ error: 'Only the owner can manage Paystack keys.' }, { status: 403 }) }
  }
  return allowed
}

/** Masked Paystack key status (env vs vault, last-4 only). */
export async function GET() {
  const allowed = await ownerGate()
  if (!allowed.ok) return allowed.response
  const status = await paystackKeyStatus()
  return NextResponse.json({ ...status, webhookUrlPath: '/api/payments/paystack/webhook' })
}

/** Save a Paystack key into the encrypted vault. Env vars still win when set. */
export async function PUT(request: Request) {
  const allowed = await ownerGate()
  if (!allowed.ok) return allowed.response
  const aal = await requireAal2({ factorRequired: true })
  if (!aal.ok) return aal.response
  const body = await request.json().catch(() => null)
  const kind = body?.kind as KeyKind
  const value = typeof body?.value === 'string' ? body.value.trim() : ''
  if (!['secret', 'public', 'webhook'].includes(kind)) return NextResponse.json({ error: 'Choose a key type.' }, { status: 400 })
  if (!value.startsWith(PREFIXES[kind])) {
    return NextResponse.json({ error: `That does not look like a Paystack ${kind === 'webhook' ? 'webhook signing secret (whsec_…)' : `${kind} key (${PREFIXES[kind]}…)`}.` }, { status: 400 })
  }
  const result = await savePaystackKey(VAULT_MAP[kind], value)
  if (!result.ok) {
    if (result.reason === 'vault_locked') {
      return NextResponse.json({ error: 'AI_ENCRYPTION_KEY is not set on the server. Add it in Vercel → Settings → Environment Variables, redeploy, then save keys here.', code: 'vault_locked' }, { status: 400 })
    }
    return NextResponse.json({ error: 'Could not save that key.' }, { status: 500 })
  }
  await audit({ actor: allowed.user, action: 'paystack.key_update', entity: 'agent_secret', entityId: VAULT_MAP[kind], detail: { kind, last4: result.last4 }, request })
  return NextResponse.json({ ok: true, last4: result.last4, ...(await paystackKeyStatus()) })
}

export async function DELETE(request: Request) {
  const allowed = await ownerGate()
  if (!allowed.ok) return allowed.response
  const aal = await requireAal2({ factorRequired: true })
  if (!aal.ok) return aal.response
  const body = await request.json().catch(() => null)
  const kind = body?.kind as KeyKind
  if (!['secret', 'public', 'webhook'].includes(kind)) return NextResponse.json({ error: 'Choose a key type.' }, { status: 400 })
  const removed = await removePaystackKey(VAULT_MAP[kind])
  if (!removed) return NextResponse.json({ error: 'Could not remove that key.' }, { status: 500 })
  await audit({ actor: allowed.user, action: 'paystack.key_remove', entity: 'agent_secret', entityId: VAULT_MAP[kind], detail: { kind }, request })
  return NextResponse.json({ ok: true, ...(await paystackKeyStatus()) })
}

/** Live-check a secret key (typed or stored) against the Paystack balance endpoint. */
export async function POST(request: Request) {
  const allowed = await ownerGate()
  if (!allowed.ok) return allowed.response
  const rate = await consumeRateLimit(`paystack-keytest:${allowed.user.id}`, 10, 3600)
  if (!rate.allowed) return NextResponse.json({ error: 'Too many key tests. Please wait a little and try again.' }, { status: 429 })
  const body = await request.json().catch(() => null)
  const typed = typeof body?.secretKey === 'string' ? body.secretKey.trim() : ''
  let toTest = typed
  if (!toTest) {
    const keys = await getPaystackKeys()
    toTest = keys.secretKey || ''
  }
  if (!toTest.startsWith('sk_')) {
    return NextResponse.json({ ok: false, error: 'No secret key to test — paste one or save one first.' }, { status: 400 })
  }
  const result = await testSecretKey(toTest)
  await audit({ actor: allowed.user, action: 'paystack.key_test', entity: 'agent_secret', entityId: 'paystack_secret_key', detail: { ok: result.ok }, request })
  return NextResponse.json({ ok: result.ok, error: result.error || null })
}

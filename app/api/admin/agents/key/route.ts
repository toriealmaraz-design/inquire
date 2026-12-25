import { NextResponse } from 'next/server'
import type { Guarded } from '@/lib/authz-server'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { consumeRateLimit } from '@/lib/rate-limit'
import { KEY_POOL_IDS, checkProviderSlots, providerKeyStatus, setSlotEnabled, type KeyPoolId } from '@/lib/ai/keys'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * AI key status (owner only). Keys live only in env vars — this route never
 * accepts, stores or returns key material. It reports provider/slot health
 * (labels, status, usage counts) and lets the owner pause one slot by its
 * position in the comma-separated env list.
 */
async function ownerGate(): Promise<Guarded> {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed
  if (allowed.principal !== 'owner') {
    return { ok: false, response: NextResponse.json({ error: 'Only the owner can view AI key status.' }, { status: 403 }) }
  }
  return allowed
}

async function statusPayload() {
  return { providers: await providerKeyStatus() }
}

export async function GET() {
  const allowed = await ownerGate()
  if (!allowed.ok) return allowed.response
  return NextResponse.json(await statusPayload())
}

/** Live-check every enabled slot (or one provider) against its provider API. */
export async function POST(request: Request) {
  const allowed = await ownerGate()
  if (!allowed.ok) return allowed.response
  const limit = await consumeRateLimit(`agent:keycheck:${allowed.user.id}`, 6, 3600)
  if (!limit.allowed) return NextResponse.json({ error: 'Too many status checks. Please wait a little and try again.' }, { status: 429 })
  const body = await request.json().catch(() => null)
  const raw = (body as { provider?: unknown })?.provider
  const provider = typeof raw === 'string' && KEY_POOL_IDS.includes(raw as KeyPoolId) ? (raw as KeyPoolId) : undefined
  const providers = await checkProviderSlots(provider)
  await audit({ actor: allowed.user, action: 'agent.key_check', entity: 'ai_key_slot', entityId: provider || 'all', detail: { provider: provider || 'all' }, request })
  return NextResponse.json({ ok: true, providers })
}

/** Pause/resume the key currently occupying a position in the env list. */
export async function PATCH(request: Request) {
  const allowed = await ownerGate()
  if (!allowed.ok) return allowed.response
  const body = await request.json().catch(() => null)
  const raw = (body as { provider?: unknown })?.provider
  const provider = typeof raw === 'string' && KEY_POOL_IDS.includes(raw as KeyPoolId) ? (raw as KeyPoolId) : null
  const position = Number((body as { position?: unknown })?.position)
  const enabled = (body as { enabled?: unknown })?.enabled
  if (!provider || !Number.isInteger(position) || position < 0 || typeof enabled !== 'boolean') {
    return NextResponse.json({ error: 'Choose a provider, slot and state.' }, { status: 400 })
  }
  const ok = await setSlotEnabled(provider, position, enabled)
  if (!ok) return NextResponse.json({ error: 'That slot is no longer present in the env list.' }, { status: 404 })
  await audit({ actor: allowed.user, action: enabled ? 'agent.key_enable' : 'agent.key_disable', entity: 'ai_key_slot', entityId: `${provider}#${position + 1}`, detail: { provider, position, enabled }, request })
  return NextResponse.json({ ok: true, ...(await statusPayload()) })
}

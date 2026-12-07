import { NextResponse } from 'next/server'
import { guard, type Guarded } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { consumeRateLimit } from '@/lib/rate-limit'
import { providerInfo, type AiProviderId } from '@/lib/ai/catalog'
import { addProviderKey, getProviderKeys, providerKeyStatus, removeProviderKeys } from '@/lib/ai/vault'
import { testProviderKey } from '@/lib/ai/gateway'
import { hasGranular, loadEffectivePermissions } from '@/lib/authz-db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Provider API-key vault (owner only). Keys are AES-256-GCM encrypted at
 * rest (AI_ENCRYPTION_KEY) and never returned — responses carry masked
 * last-4 status only. Every change is audit-logged without key material.
 * When the role engine is on, the granular ai.keys capability is also
 * required (it is critical/Owner-only in the seeded matrix).
 */
async function ownerGate(): Promise<Guarded | { ok: false; response: NextResponse }> {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed
  if (allowed.principal !== 'owner') {
    return { ok: false, response: NextResponse.json({ error: 'Only the owner can manage AI provider keys.' }, { status: 403 }) }
  }
  const perms = await loadEffectivePermissions(allowed.user.id, allowed.user.role).catch(() => null)
  if (perms && !hasGranular(perms, 'ai.keys')) {
    return { ok: false, response: NextResponse.json({ error: 'Your role does not allow this action.' }, { status: 403 }) }
  }
  return allowed
}

function parseProvider(body: unknown): AiProviderId | null {
  const id = (body as { provider?: unknown })?.provider
  return typeof id === 'string' && providerInfo(id) ? (id as AiProviderId) : null
}

async function statusPayload() {
  const providers = await providerKeyStatus()
  return { providers, vaultUnlocked: providers[0]?.unlocked ?? false }
}

export async function GET() {
  const allowed = await ownerGate()
  if (!allowed.ok) return allowed.response
  return NextResponse.json(await statusPayload())
}

/** Add a key to a provider's vault pool (append; duplicates refused). */
export async function PUT(request: Request) {
  const allowed = await ownerGate()
  if (!allowed.ok) return allowed.response
  const body = await request.json().catch(() => null)
  const provider = parseProvider(body)
  if (!provider) return NextResponse.json({ error: 'Choose a provider.' }, { status: 400 })
  const apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : ''
  const result = await addProviderKey(provider, apiKey)
  if (!result.ok) {
    if (result.reason === 'invalid_key') return NextResponse.json({ error: 'Paste a valid API key (10–500 characters, no spaces).' }, { status: 400 })
    if (result.reason === 'vault_locked') {
      return NextResponse.json({
        error: 'AI_ENCRYPTION_KEY is not set on the server. Add any long random string under Vercel → Settings → Environment Variables as AI_ENCRYPTION_KEY, redeploy, then save keys here. Provider keys set as env vars still work meanwhile.',
        code: 'vault_locked',
      }, { status: 400 })
    }
    if (result.reason === 'duplicate') return NextResponse.json({ error: 'That key is already saved for this provider.' }, { status: 409 })
    return NextResponse.json({ error: 'Could not save the key.' }, { status: 500 })
  }
  await audit({ actor: allowed.user, action: 'agent.key_add', entity: 'agent_secret', entityId: provider, detail: { provider, last4: result.last4 }, request })
  return NextResponse.json({ ok: true, last4: result.last4, ...(await statusPayload()) })
}

/** Remove vault keys for a provider: one matching last-4, or all vault keys when omitted. */
export async function DELETE(request: Request) {
  const allowed = await ownerGate()
  if (!allowed.ok) return allowed.response
  const body = await request.json().catch(() => null)
  const provider = parseProvider(body)
  if (!provider) return NextResponse.json({ error: 'Choose a provider.' }, { status: 400 })
  const last4 = typeof body?.last4 === 'string' && body.last4.trim() ? body.last4.trim() : undefined
  const result = await removeProviderKeys(provider, last4)
  if (!result.ok) return NextResponse.json({ error: 'Could not remove keys.' }, { status: 500 })
  await audit({ actor: allowed.user, action: 'agent.key_remove', entity: 'agent_secret', entityId: provider, detail: { provider, last4: last4 || 'all', removed: result.removed }, request })
  return NextResponse.json({ ok: true, removed: result.removed, ...(await statusPayload()) })
}

/** Live-check a key without saving it (or the first saved key when apiKey is omitted). */
export async function POST(request: Request) {
  const allowed = await ownerGate()
  if (!allowed.ok) return allowed.response
  const limit = await consumeRateLimit(`agent:keytest:${allowed.user.id}`, 10, 3600)
  if (!limit.allowed) return NextResponse.json({ error: 'Too many key tests. Please wait a little and try again.' }, { status: 429 })
  const body = await request.json().catch(() => null)
  const provider = parseProvider(body)
  if (!provider) return NextResponse.json({ error: 'Choose a provider.' }, { status: 400 })
  const typed = typeof body?.apiKey === 'string' ? body.apiKey.trim() : ''
  let keyToTest = typed
  if (!keyToTest) {
    const keys = await getProviderKeys(provider)
    keyToTest = keys[0] || ''
  }
  if (!keyToTest || keyToTest.length < 10 || /\s/.test(keyToTest)) {
    return NextResponse.json({ error: 'No usable key to test — paste one or save one first.', ok: false }, { status: 400 })
  }
  const result = await testProviderKey(provider, keyToTest)
  await audit({ actor: allowed.user, action: 'agent.key_test', entity: 'agent_secret', entityId: provider, detail: { provider, ok: result.ok }, request })
  return NextResponse.json({ ok: result.ok, error: result.error || null })
}

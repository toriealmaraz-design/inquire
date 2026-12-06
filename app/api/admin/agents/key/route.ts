import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { agentSecrets } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'

export const runtime = 'nodejs'

const KEY_NAME = 'gateway_api_key'



/** Store the AI gateway API key server-side only. Never returned in responses. */
export async function PUT(request: Request) {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response
  if (allowed.principal !== 'owner') {
    return NextResponse.json({ error: 'Only the owner can manage the AI API key.' }, { status: 403 })
  }
  const { user } = allowed

  const body = await request.json().catch(() => null)
  const apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : ''
  if (apiKey.length < 10 || apiKey.length > 500 || /\s/.test(apiKey)) {
    return NextResponse.json({ error: 'Paste a valid API key (no spaces).' }, { status: 400 })
  }

  await db.insert(agentSecrets).values({ key: KEY_NAME, value: apiKey, updatedAt: new Date() })
    .onConflictDoUpdate({ target: agentSecrets.key, set: { value: apiKey, updatedAt: new Date() } })
  await audit({ actor: user, action: 'agent.key_update', entity: 'agent_secret', entityId: KEY_NAME, detail: { last4: apiKey.slice(-4) }, request })
  return NextResponse.json({ keySet: true, keyLast4: apiKey.slice(-4) })
}

export async function DELETE(request: Request) {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response
  if (allowed.principal !== 'owner') {
    return NextResponse.json({ error: 'Only the owner can manage the AI API key.' }, { status: 403 })
  }
  const { user } = allowed

  await db.delete(agentSecrets).where(eq(agentSecrets.key, KEY_NAME))
  await audit({ actor: user, action: 'agent.key_clear', entity: 'agent_secret', entityId: KEY_NAME, detail: {}, request })
  return NextResponse.json({ keySet: false, keyLast4: null })
}

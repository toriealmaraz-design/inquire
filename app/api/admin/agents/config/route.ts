import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { AGENT_IDS, defaultAgentConfig, getGatewayApiKey, loadAgentConfig, sanitizeAgentConfig, type AgentConfig } from '@/lib/agents/shared'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response
  const [config, envKey] = await Promise.all([loadAgentConfig(), Promise.resolve(process.env.AI_GATEWAY_API_KEY || null)])
  const storedKey = envKey ? null : await getGatewayApiKey()
  const effectiveKey = envKey || storedKey
  return NextResponse.json({
    config,
    defaults: defaultAgentConfig,
    keySet: !!effectiveKey,
    keySource: envKey ? 'env' : storedKey ? 'database' : null,
    keyLast4: effectiveKey ? effectiveKey.slice(-4) : null,
  })
}

export async function PATCH(request: Request) {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response
  if (allowed.principal !== 'owner') {
    return NextResponse.json({ error: 'Only the owner can change agent settings.' }, { status: 403 })
  }
  const { user } = allowed
  const body = await request.json().catch(() => null)
  const incoming = (body?.config || {}) as Partial<AgentConfig>
  const current = await loadAgentConfig()
  const merged = sanitizeAgentConfig({
    enabled: incoming.enabled ?? current.enabled,
    monthlyCapUsd: incoming.monthlyCapUsd ?? current.monthlyCapUsd,
    agents: Object.fromEntries(AGENT_IDS.map((id) => [id, {
      enabled: incoming.agents?.[id]?.enabled ?? current.agents[id].enabled,
      model: incoming.agents?.[id]?.model ?? current.agents[id].model,
    }])),
  })

  await db.insert(settings).values({ id: 1, agentConfig: merged, updatedAt: new Date() })
    .onConflictDoUpdate({ target: settings.id, set: { agentConfig: merged, updatedAt: new Date() } })
  await audit({ actor: user, action: 'agent.config_update', entity: 'settings', entityId: 1, detail: { enabled: merged.enabled, monthlyCapUsd: merged.monthlyCapUsd }, request })
  return NextResponse.json({ config: merged })
}

import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { AGENT_IDS, defaultAgentConfig, loadAgentConfig, sanitizeAgentConfig, type AgentConfig } from '@/lib/agents/shared'
import { providerKeyStatus } from '@/lib/ai/vault'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response
  const [config, providers] = await Promise.all([loadAgentConfig(), providerKeyStatus()])
  const keySet = providers.some((p) => p.envLast4s.length > 0 || p.vaultLast4s.length > 0)
  return NextResponse.json({
    config,
    defaults: defaultAgentConfig,
    keySet,
    keySource: keySet ? 'providers' : null,
    keyLast4: null,
    providers,
    vaultUnlocked: providers[0]?.unlocked ?? false,
    needsReentry: providers.some((p) => p.needsReentry),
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
    dailyTokenCap: incoming.dailyTokenCap ?? current.dailyTokenCap,
    agents: Object.fromEntries(AGENT_IDS.map((id) => [id, {
      enabled: incoming.agents?.[id]?.enabled ?? current.agents[id].enabled,
      model: incoming.agents?.[id]?.model ?? current.agents[id].model,
      tierCap: incoming.agents?.[id]?.tierCap ?? current.agents[id].tierCap,
    }])),
  })

  await db.insert(settings).values({ id: 1, agentConfig: merged, updatedAt: new Date() })
    .onConflictDoUpdate({ target: settings.id, set: { agentConfig: merged, updatedAt: new Date() } })
  await audit({ actor: user, action: 'agent.config_update', entity: 'settings', entityId: 1, detail: { enabled: merged.enabled, monthlyCapUsd: merged.monthlyCapUsd }, request })
  return NextResponse.json({ config: merged })
}

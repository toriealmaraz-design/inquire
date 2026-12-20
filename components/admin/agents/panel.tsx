import { useEffect, useState } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

type AgentStatus = 'available' | 'unavailable'

type AgentInfo = {
  id: string
  name: string
  status: AgentStatus
  tokensToday: number
  monthlyUsd: number
  model: string
}

export function AgentPanel() {
  const [agents, setAgents] = useState<AgentInfo[]>([])
  const [config, setConfig] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      setLoading(true)
      try {
        const [configResp, runsResp] = await Promise.all([
          fetch('/api/admin/agents/config'),
          fetch('/api/admin/agents/runs?agent=intake'),
        ])

        const configData = await configResp.json()
        const runs = await runsResp.json()

        setConfig(configData)

        const agentData = ['intake', 'triage', 'copilot', 'digest', 'helper'].map((id) => {
          const agentConfig = configData.config?.agents?.[id as keyof typeof configData.config.agents]
          const isEnabled = configData.config?.enabled !== false && agentConfig?.enabled !== false
          const status: AgentStatus = isEnabled ? 'available' : 'unavailable'
          return {
            id,
            name: id.replace(/([A-Z])/g, ' $1').trim(),
            status,
            tokensToday: 0,
            monthlyUsd: 0,
            model: agentConfig?.model || 'default',
          } as AgentInfo
        })

        setAgents(agentData)
      } catch (e) {
        // Error handled - agent panel will show stale state on retry
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  if (loading) {
    return (
      <main className="p-6">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-current mx-auto my-4"></div>
        <p className="text-center text-[var(--gn-muted)]">Loading agent status...</p>
      </main>
    )
  }

  if (!config) return null

  return (
    <main className="p-6">
      <h1 className="text-2xl font-display font-bold text-[var(--gn-ink)] mb-6">Agent Coordination Panel</h1>

      <Card className="mb-8">
        <h2 className="font-display font-bold text-[var(--gn-ink)] mb-4">Agent Status Overview</h2>
        <p className="text-[var(--gn-muted)] mb-4">
          Summary of all agent states, token usage, and monthly spend
        </p>

        <div className="space-y-4">
          {agents.map((a) => (
            <Card key={a.id} className="p-4 border-t">
              <div className="flex items-start gap-3">
                <div className="w-8 rounded-full bg-[var(--gn-bg)] border border-[var(--gn-border)]/50 flex items-center justify-center text-sm">
                  {a.name.charAt(0)}
                </div>
                <div className="flex-1">
                  <p className="font-medium text-[var(--gn-ink)]">{a.name}</p>
                  <p className="text-xs text-[var(--gn-muted)]">{a.status}</p>
                </div>
                <div className="w-24 text-right">
                  <p className="font-mono text-sm">{a.tokensToday} tokens</p>
                  <p className="text-xs text-[var(--gn-muted)]">today</p>
                  <p className="font-mono text-sm">${a.monthlyUsd.toFixed(2)}</p>
                  <p className="text-xs text-[var(--gn-muted)]">this month</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="font-display font-bold text-[var(--gn-ink)] mb-4">Monthly Spend</h2>
        <p className="text-[var(--gn-muted)] mb-4">
          Current month USD spend across all agents
        </p>
        <p className="text-[var(--gn-muted)] small">
          Total: ${config.monthlyCapUsd ? config.monthlyCapUsd.toFixed(2) : '0.00'}
        </p>
      </Card>

      <div className="mt-8 p-6 rounded-2xl bg-[var(--gn-bg)]/50 border border-[var(--gn-border)]/50">
        <Button
          className="rounded-lg bg-[var(--gn-accent)] px-6 py-3 text-sm font-bold text-[var(--gn-bg)] hover:bg-[var(--gn-bg)]/90 transition-colors w-full"
          onClick={() => window.location.href = '/api/admin/agents/config'}
        >
          Manage Agent Configuration
        </Button>
      </div>
    </main>
  )
}

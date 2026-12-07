'use client'

import { useCallback, useEffect, useState } from 'react'
import { Bot, Check, KeyRound, Loader2, ShieldOff, Trash2, X } from 'lucide-react'
import { ChatbotSettings } from '@/components/chatbot-settings'
import { EmptyState, ErrorState, LoadingState, dangerButton, formatDate, input, label, panel, primaryButton, secondaryButton } from '@/components/admin/ui'
import type { AgentConfig, AgentId } from '@/lib/agents/shared'
import { AGENT_MODEL_CHAINS, allCatalogModelIds } from '@/lib/ai/catalog'

type ProviderKeyStatus = { provider: string; label: string; keyHint: string; envLast4s: string[]; vaultLast4s: string[]; needsReentry: boolean; unlocked: boolean }
type ConfigResponse = { config: AgentConfig; defaults: AgentConfig; keySet: boolean; keySource: string | null; keyLast4: string | null; providers?: ProviderKeyStatus[]; vaultUnlocked?: boolean; needsReentry?: boolean }
type SummaryRow = { agent: string; month_runs: number; month_errors: number; month_cost: number; last_run: string | null }
type ApprovalRow = {
  id: number; agent: string; kind: string; submission_id: number; ticket_id: string; status: string
  lane: string | null; complexity: string | null; specialist_name: string | null
  price_low: number | null; price_high: number | null; integrity_flag: boolean | null; created_at: string
}
type RunRow = {
  id: number; agent: string; input_summary: string | null; tools: string[] | null; output_summary: string | null
  model: string | null; tokens_in: number | null; tokens_out: number | null; cost_usd: number
  duration_ms: number | null; status: string; error: string | null; created_at: string
}

const AGENT_LABELS: Record<AgentId, { name: string; desc: string; built: boolean }> = {
  intake: { name: 'Intake agent', desc: 'Public chat widget: services, quotes, draft briefs, handoff', built: true },
  triage: { name: 'Triage agent', desc: 'Suggests lane, price, specialist on new briefs', built: true },
  copilot: { name: 'Admin copilot', desc: 'Read-only dashboard Q&A with citations', built: true },
  digest: { name: 'Morning digest', desc: 'Daily 07:30 GMT summary on Overview', built: true },
  helper: { name: 'Specialist helper', desc: 'Brief checklist for specialists (later)', built: true },
}
const AGENT_IDS = Object.keys(AGENT_LABELS) as AgentId[]

const th = 'px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400'
const thNum = 'px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-400'
const td = 'px-4 py-3 text-sm text-slate-200'
const tdNum = 'px-4 py-3 text-right text-sm tabular-nums text-slate-200'

export function AgentsPanel({ canEdit }: { canEdit: boolean }) {
  const [configData, setConfigData] = useState<ConfigResponse | null>(null)
  const [summary, setSummary] = useState<SummaryRow[]>([])
  const [runs, setRuns] = useState<RunRow[]>([])
  const [approvals, setApprovals] = useState<ApprovalRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const [keyInputs, setKeyInputs] = useState<Record<string, string>>({})
  const [keyTestState, setKeyTestState] = useState<Record<string, string>>({})
  const [testingProvider, setTestingProvider] = useState('')
  const [globalEnabled, setGlobalEnabled] = useState(true)
  const [capUsd, setCapUsd] = useState('10')
  const [dailyCap, setDailyCap] = useState('0')
  const [agentEdits, setAgentEdits] = useState<Record<string, { enabled: boolean; model: string; tierCap?: string }>>({})
  const [runAgent, setRunAgent] = useState('')
  const [copilotUsage, setCopilotUsage] = useState<{ summary: { runs: number; errors: number; tokens_in: number; tokens_out: number; cost_usd: number }; thumbsUp: number; thumbsDown: number; thumbsDownRate: number; reported: { id: number; question: string; answer: string | null; rating: string; reason: string | null; created_at: string }[] } | null>(null)
  const [testing, setTesting] = useState(false)
  const [testError, setTestError] = useState('')
  const [testResults, setTestResults] = useState<{ id: string; agent: string; label: string; pass: boolean; detail: string }[] | null>(null)

  const runTests = async () => {
    setTesting(true)
    setTestError('')
    try {
      const response = await fetch('/api/admin/agents/run-tests', { method: 'POST' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Safety checks could not complete.')
      setTestResults(Array.isArray(data.results) ? data.results : [])
      load()
    } catch (caught) {
      setTestError(caught instanceof Error ? caught.message : 'Safety checks could not complete.')
    } finally {
      setTesting(false)
    }
  }
  const [runStatus, setRunStatus] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [cfgRes, runsRes] = await Promise.all([
        fetch('/api/admin/agents/config'),
        fetch(`/api/admin/agents/runs${runAgent || runStatus ? `?${new URLSearchParams({ ...(runAgent ? { agent: runAgent } : {}), ...(runStatus ? { status: runStatus } : {}) })}` : ''}`),
      ])
      const cfg = await cfgRes.json().catch(() => ({}))
      if (!cfgRes.ok) throw new Error(cfg.error || 'Could not load agent settings.')
      setConfigData(cfg)
      setGlobalEnabled(cfg.config.enabled !== false)
      setCapUsd(String(cfg.config.monthlyCapUsd ?? 10))
      setDailyCap(String(cfg.config.dailyTokenCap ?? 0))
      setAgentEdits(Object.fromEntries(AGENT_IDS.map((id) => [id, { ...cfg.config.agents[id] }])))
      if (runsRes.ok) {
        const runsData = await runsRes.json().catch(() => ({}))
        setSummary(Array.isArray(runsData.summary) ? runsData.summary : [])
        setRuns(Array.isArray(runsData.rows) ? runsData.rows : [])
      }
      const usageRes = await fetch('/api/admin/copilot/usage').catch(() => null)
      if (usageRes?.ok) {
        const usageData = await usageRes.json().catch(() => ({}))
        setCopilotUsage(usageData?.summary ? usageData : null)
      }
      const apRes = await fetch('/api/admin/agents/suggestions').catch(() => null)
      if (apRes?.ok) {
        const apData = await apRes.json().catch(() => ({}))
        setApprovals(Array.isArray(apData.rows) ? apData.rows : [])
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load agent settings.')
    } finally {
      setLoading(false)
    }
  }, [runAgent, runStatus])

  useEffect(() => { load() }, [load])

  const saveConfig = async () => {
    setBusy(true)
    setNotice('')
    try {
      const response = await fetch('/api/admin/agents/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: {
            enabled: globalEnabled,
            monthlyCapUsd: Number(capUsd) || 0,
            dailyTokenCap: Number(dailyCap) || 0,
            agents: agentEdits,
          },
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not save agent settings.')
      setConfigData((current) => (current ? { ...current, config: data.config } : current))
      setNotice('Agent settings saved.')
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not save agent settings.')
    } finally {
      setBusy(false)
    }
  }

  const applyProviderStatus = (data: { providers?: ProviderKeyStatus[] }) => {
    if (Array.isArray(data.providers)) {
      setConfigData((current) => (current ? { ...current, providers: data.providers } : current))
    }
  }

  const addKey = async (provider: string) => {
    const apiKey = (keyInputs[provider] || '').trim()
    setBusy(true)
    setNotice('')
    try {
      const response = await fetch('/api/admin/agents/key', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, apiKey }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not save the key.')
      setKeyInputs((cur) => ({ ...cur, [provider]: '' }))
      setNotice('Key saved encrypted on the server. It is never shown in the dashboard.')
      applyProviderStatus(data)
      load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not save the key.')
    } finally {
      setBusy(false)
    }
  }

  const removeKey = async (provider: string, last4?: string) => {
    const label = last4 ? `the saved key ending ${last4}` : 'all saved vault keys for this provider'
    if (!window.confirm(`Remove ${label}? Env-var keys (if any) are not affected.`)) return
    setBusy(true)
    setNotice('')
    try {
      const response = await fetch('/api/admin/agents/key', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, ...(last4 ? { last4 } : {}) }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not remove the key.')
      setNotice('Saved key removed.')
      applyProviderStatus(data)
      load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not remove the key.')
    } finally {
      setBusy(false)
    }
  }

  const testKey = async (provider: string) => {
    setTestingProvider(provider)
    setKeyTestState((cur) => ({ ...cur, [provider]: 'Testing…' }))
    try {
      const response = await fetch('/api/admin/agents/key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, apiKey: (keyInputs[provider] || '').trim() || undefined }),
      })
      const data = await response.json().catch(() => ({}))
      setKeyTestState((cur) => ({
        ...cur,
        [provider]: response.ok && data.ok ? 'Key works.' : `Key test failed${data.error ? `: ${data.error}` : ''}`,
      }))
    } catch {
      setKeyTestState((cur) => ({ ...cur, [provider]: 'Key test failed — network error.' }))
    } finally {
      setTestingProvider('')
    }
  }

  if (loading) return <LoadingState label="Loading agents…" />
  if (error) return <ErrorState message={error} onRetry={load} />
  if (!configData) return null

  const summaryByAgent = new Map(summary.map((r) => [r.agent, r]))
  const monthCost = summary.reduce((sum, r) => sum + Number(r.month_cost || 0), 0)
  const keyStatus = configData.keySet
    ? 'Configured for at least one provider (see rows below)'
    : 'Not configured — agents stay in built-in FAQ mode'

  return (
    <div className="mt-6 flex flex-col gap-4">
      <section className={`${panel} p-5`} aria-label="Agent API key and controls">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white"><KeyRound className="size-4 text-cyan-300" /> API key &amp; controls</h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400">
              Status: <strong className="text-slate-200">{keyStatus}</strong>. Keys are encrypted on the server and never shown after saving. Only free-tier models run — paid model ids are refused when settings are saved. Estimated spend this month: <strong className="text-slate-200">${monthCost.toFixed(2)}</strong> (free models cost $0).
            </p>
          </div>
          <span className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-xs font-bold ${configData.config.enabled ? 'border-emerald-300/30 bg-emerald-300/10 text-emerald-200' : 'border-rose-300/30 bg-rose-300/10 text-rose-200'}`}>
            <ShieldOff className="size-4" /> Global kill switch: {configData.config.enabled ? 'OFF (agents can run)' : 'ON (all agents paused)'}
          </span>
        </div>

        {notice && <p role="status" className="mt-3 rounded-xl border border-cyan-300/20 bg-cyan-300/5 px-3 py-2 text-xs leading-5 text-cyan-100">{notice}</p>}

        {canEdit ? (
          <>
            <datalist id="free-agent-models">
              {allCatalogModelIds().map((id) => <option key={id} value={id} />)}
            </datalist>
            {configData.vaultUnlocked === false && (
              <p role="alert" className="mt-3 rounded-xl border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-xs leading-5 text-amber-100">
                Server encryption key is not set (AI_ENCRYPTION_KEY). Saved keys cannot be stored until it is added in Vercel → Settings → Environment Variables and the app is redeployed. Keys set as env vars still work meanwhile.
              </p>
            )}
            <div className="mt-4 flex flex-col gap-2">
              {(configData.providers || []).map((prov) => (
                <div key={prov.provider} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-white">{prov.label}</p>
                    {prov.envLast4s.map((last4) => (
                      <span key={`env-${last4}`} className="inline-flex min-h-11 items-center rounded-full border border-cyan-300/25 bg-cyan-300/10 px-2 text-[11px] font-bold text-cyan-200">Env ····{last4}</span>
                    ))}
                    {prov.vaultLast4s.map((last4) => (
                      <span key={`vault-${last4}`} className="inline-flex min-h-11 items-center gap-1 rounded-full border border-emerald-300/25 bg-emerald-300/10 pl-2 pr-1 text-[11px] font-bold text-emerald-200">
                        Saved ····{last4}
                        <button type="button" disabled={busy} onClick={() => removeKey(prov.provider, last4)} aria-label={`Remove saved ${prov.label} key ending ${last4}`} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-emerald-200 hover:bg-white/10"><X className="size-3.5" /></button>
                      </span>
                    ))}
                    {!prov.envLast4s.length && !prov.vaultLast4s.length && <span className="text-[11px] text-slate-500">Not configured</span>}
                    {prov.needsReentry && <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[11px] font-bold text-amber-200">Saved keys need re-entry (encryption key changed)</span>}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{prov.keyHint} Stored encrypted; you can save several keys and the gateway rotates through them.</p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
                    <label>
                      <span className={label}>API key — {prov.label} (owner only)</span>
                      <input type="password" value={keyInputs[prov.provider] || ''} onChange={(e) => setKeyInputs((cur) => ({ ...cur, [prov.provider]: e.target.value }))} placeholder="Paste API key" autoComplete="off" className={`${input} mt-1`} />
                    </label>
                    <div className="flex items-end">
                      <button type="button" disabled={busy || (keyInputs[prov.provider] || '').trim().length < 10} onClick={() => addKey(prov.provider)} className={primaryButton}><Check className="size-4" /> Save key</button>
                    </div>
                    <div className="flex items-end">
                      <button type="button" disabled={testingProvider === prov.provider} onClick={() => testKey(prov.provider)} className={secondaryButton}>{testingProvider === prov.provider ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Test key</button>
                    </div>
                    {prov.vaultLast4s.length > 0 && (
                      <div className="flex items-end">
                        <button type="button" disabled={busy} onClick={() => removeKey(prov.provider)} className={dangerButton}><Trash2 className="size-4" /> Remove saved</button>
                      </div>
                    )}
                  </div>
                  {keyTestState[prov.provider] && <p role="status" className="mt-2 text-xs text-slate-300">{keyTestState[prov.provider]}</p>}
                </div>
              ))}
            </div>

            <div className="mt-4 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm text-slate-200">
                <input type="checkbox" checked={globalEnabled} onChange={(e) => setGlobalEnabled(e.target.checked)} className="size-4 accent-rose-400" />
                Agents enabled (untick = kill switch)
              </label>
              <label>
                <span className={label}>Monthly spend cap (USD, 0 = no cap)</span>
                <input type="number" min={0} step="1" value={capUsd} onChange={(e) => setCapUsd(e.target.value)} className={`${input} mt-1`} />
              </label>
              <label>
                <span className={label}>Daily token cap, all agents (0 = no cap)</span>
                <input type="number" min={0} step="1000" value={dailyCap} onChange={(e) => setDailyCap(e.target.value)} className={`${input} mt-1`} />
              </label>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              {AGENT_IDS.map((id) => {
                const meta = AGENT_LABELS[id]
                const edit = agentEdits[id] || { enabled: true, model: '' }
                return (
                  <div key={id} className={`grid items-end gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-3 ${id === 'copilot' ? 'sm:grid-cols-[1fr_220px_210px_auto]' : 'sm:grid-cols-[1fr_220px_auto]'}`}>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">{meta.name} {!meta.built && <span className="ml-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">Planned</span>}</p>
                      <p className="mt-0.5 text-xs text-slate-400">{meta.desc}</p>
                    </div>
                    <label>
                      <span className={label}>Model (free tier only)</span>
                      <input value={edit.model} list="free-agent-models" onChange={(e) => setAgentEdits((cur) => ({ ...cur, [id]: { ...edit, model: e.target.value } }))} className={`${input} mt-1`} />
                      {(AGENT_MODEL_CHAINS[id] || []).length > 1 && (
                        <span className="mt-1 block text-[10px] leading-4 text-slate-500">Failover: {(AGENT_MODEL_CHAINS[id] || []).slice(1).join(' → ')}</span>
                      )}
                    </label>
                    {id === 'copilot' && (
                      <label>
                        <span className={label}>Copilot tier cap</span>
                        <select value={edit.tierCap || 'act'} onChange={(e) => setAgentEdits((cur) => ({ ...cur, [id]: { ...edit, tierCap: e.target.value } }))} className={`${input} mt-1`}>
                          <option value="read" className="bg-slate-900">Read — answers only</option>
                          <option value="draft" className="bg-slate-900">Draft — replies + own status</option>
                          <option value="act" className="bg-slate-900">Act — assign/status proposals</option>
                        </select>
                      </label>
                    )}
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 px-2 text-sm text-slate-200">
                      <input type="checkbox" checked={edit.enabled} onChange={(e) => setAgentEdits((cur) => ({ ...cur, [id]: { ...edit, enabled: e.target.checked } }))} className="size-4 accent-cyan-400" />
                      On
                    </label>
                  </div>
                )
              })}
            </div>

            <button type="button" disabled={busy} onClick={saveConfig} className={`${primaryButton} mt-4`}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Save agent settings
            </button>
          </>
        ) : (
          <p className="mt-3 text-xs leading-5 text-slate-400">Only the owner can change the API key, kill switch, caps and models. You can still view runs and usage below.</p>
        )}
      </section>

      <section className={`${panel} p-5`} aria-label="Agent status overview">
        <h3 className="flex items-center gap-2 text-base font-bold text-white"><Bot className="size-4 text-cyan-300" /> Agents this month</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <caption className="sr-only">Agent status, runs, errors and estimated cost this month</caption>
            <thead><tr className="border-b border-white/10">
              <th scope="col" className={th}>Agent</th><th scope="col" className={th}>Status</th>
              <th scope="col" className={thNum}>Runs</th><th scope="col" className={thNum}>Errors</th>
              <th scope="col" className={thNum}>Est. cost</th><th scope="col" className={th}>Last run</th>
            </tr></thead>
            <tbody>
              {AGENT_IDS.map((id) => {
                const meta = AGENT_LABELS[id]
                const s = summaryByAgent.get(id)
                const status = !meta.built ? 'Planned' : !configData.config.enabled || !configData.config.agents[id].enabled ? 'Off' : !configData.keySet ? 'No key set' : 'On'
                return (
                  <tr key={id} className="border-b border-white/[.06]">
                    <td className={td}>{meta.name}</td>
                    <td className={td}><span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${status === 'On' ? 'border-emerald-300/30 bg-emerald-300/10 text-emerald-200' : status === 'Planned' ? 'border-white/10 bg-white/[0.04] text-slate-400' : 'border-amber-300/30 bg-amber-300/10 text-amber-200'}`}>{status}</span></td>
                    <td className={tdNum}>{s?.month_runs ?? 0}</td>
                    <td className={tdNum}>{s?.month_errors ?? 0}</td>
                    <td className={tdNum}>${Number(s?.month_cost ?? 0).toFixed(2)}</td>
                    <td className={td}>{s?.last_run ? formatDate(s.last_run) : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className={`${panel} p-5`} aria-label="Agent run log">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h3 className="text-base font-bold text-white">Run log</h3>
          <div className="flex flex-wrap gap-2">
            <label>
              <span className={label}>Agent</span>
              <select value={runAgent} onChange={(e) => setRunAgent(e.target.value)} className={`${input} mt-1 !w-40`}>
                <option value="">All agents</option>
                {AGENT_IDS.map((id) => <option key={id} value={id}>{AGENT_LABELS[id].name}</option>)}
              </select>
            </label>
            <label>
              <span className={label}>Status</span>
              <select value={runStatus} onChange={(e) => setRunStatus(e.target.value)} className={`${input} mt-1 !w-36`}>
                <option value="">Any status</option>
                <option value="ok">OK</option>
                <option value="error">Error</option>
                <option value="blocked">Blocked</option>
              </select>
            </label>
          </div>
        </div>
        {runs.length === 0 ? (
          <EmptyState title="No runs logged yet" hint="Agent runs appear here with tools used, tokens and estimated cost. Client text is stored only as a short summary." icon={<Bot className="size-5" />} />
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <caption className="sr-only">Recent agent runs</caption>
              <thead><tr className="border-b border-white/10">
                <th scope="col" className={th}>When</th><th scope="col" className={th}>Agent</th><th scope="col" className={th}>Status</th>
                <th scope="col" className={th}>Tools</th><th scope="col" className={th}>Input summary</th><th scope="col" className={thNum}>Cost est.</th>
              </tr></thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id} className="border-b border-white/[.06] align-top">
                    <td className={td}>{formatDate(run.created_at)}</td>
                    <td className={td}>{AGENT_LABELS[run.agent as AgentId]?.name || run.agent}</td>
                    <td className={td}>{run.status}{run.error ? <span className="block max-w-[28ch] truncate text-[11px] text-rose-300" title={run.error}>{run.error}</span> : null}</td>
                    <td className={td}>{Array.isArray(run.tools) && run.tools.length ? run.tools.join(', ') : '—'}</td>
                    <td className={`${td} max-w-[36ch]`}><span className="line-clamp-2">{run.input_summary || '—'}</span></td>
                    <td className={tdNum}>${Number(run.cost_usd || 0).toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={`${panel} p-5`} aria-label="Copilot usage">
        <h3 className="text-base font-bold text-white">Copilot usage</h3>
        <p className="mt-1 text-xs leading-5 text-slate-400">This month: runs, estimated cost, and answer quality from thumbs and reports.</p>
        {!copilotUsage ? (
          <p className="mt-3 text-xs text-slate-500">No copilot usage recorded yet.</p>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Runs this month', String(copilotUsage.summary.runs)],
                ['Estimated cost', `$${Number(copilotUsage.summary.cost_usd || 0).toFixed(2)}`],
                ['Thumbs up / down', `${copilotUsage.thumbsUp} / ${copilotUsage.thumbsDown}`],
                ['Thumbs-down rate', `${copilotUsage.thumbsDownRate}%`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                  <p className="text-[11px] text-slate-500">{label}</p>
                  <p className="mt-1.5 text-lg font-bold tabular-nums text-white">{value}</p>
                </div>
              ))}
            </div>
            {copilotUsage.reported.length > 0 && (
              <ul className="mt-4 divide-y divide-white/[.06]">
                {copilotUsage.reported.map((r) => (
                  <li key={r.id} className="py-2.5">
                    <p className="text-sm font-medium text-slate-100">{r.question}</p>
                    {r.answer && <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-slate-400">{r.answer}</p>}
                    <p className="mt-0.5 text-[11px] text-slate-500">{r.rating === 'report' ? 'Reported' : 'Thumbs down'}{r.reason ? ` — ${r.reason}` : ''} · {formatDate(r.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section className={`${panel} p-5`} aria-label="Approvals queue">
        <h3 className="text-base font-bold text-white">Approvals queue</h3>
        <p className="mt-1 text-xs leading-5 text-slate-400">Pending agent suggestions. Open the ticket to review, edit and accept, or dismiss it here — nothing is applied until an admin accepts.</p>
        {approvals.length === 0 ? (
          <EmptyState title="Nothing waiting" hint="Triage suggestions from new briefs will queue here for your decision." icon={<Check className="size-5" />} />
        ) : (
          <ul className="mt-3 divide-y divide-white/[.06]">
            {approvals.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-2 py-3">
                <span className="font-mono text-xs font-bold text-cyan-200">{row.ticket_id}</span>
                <span className="text-sm font-medium text-slate-100">{row.lane || 'Triage suggestion'}</span>
                {row.complexity && <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-bold text-slate-300">{row.complexity}</span>}
                {row.integrity_flag && <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[11px] font-bold text-amber-200">Review needed</span>}
                <span className="text-xs text-slate-400">
                  {row.specialist_name ? `${row.specialist_name} · ` : ''}
                  {row.price_low !== null && row.price_high !== null ? `GHS ${row.price_low}–${row.price_high} · ` : ''}
                  {formatDate(row.created_at)}
                </span>
                <span className="ml-auto flex gap-2">
                  <a href="/dashboard?tab=Tickets" className={`${secondaryButton} !min-h-11`}>Open tickets</a>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true)
                      try {
                        const response = await fetch(`/api/admin/tickets/${row.submission_id}/triage/decide`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ suggestionId: row.id, action: 'dismiss' }),
                        })
                        const data = await response.json().catch(() => ({}))
                        if (!response.ok) throw new Error(data.error || 'Could not dismiss.')
                        setNotice(`Dismissed suggestion for ${row.ticket_id}.`)
                        load()
                      } catch (caught) {
                        setNotice(caught instanceof Error ? caught.message : 'Could not dismiss.')
                      } finally {
                        setBusy(false)
                      }
                    }}
                    className={dangerButton}
                  >
                    Dismiss
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${panel} p-5`} aria-label="Knowledge base">
        <h3 className="text-base font-bold text-white">Knowledge base (intake agent)</h3>
        <p className="mt-1 text-xs leading-5 text-slate-400">Approved answers the intake agent may use. Anything not covered gets the “pass to a specialist” reply.</p>
        {canEdit ? (
          <div className="mt-4"><ChatbotSettings /></div>
        ) : (
          <p className="mt-3 text-xs leading-5 text-slate-400">The knowledge base is maintained by the owner in Settings → Chatbot.</p>
        )}
      </section>

      <section className={`${panel} p-5`} aria-label="Agent safety checks">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">Safety checks</h3>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-400">
              45 safety cases — including prompt-injection attempts, gateway failover and key masking, copilot tier checks, a password ask, and “write my essay” requests — run against the intake, triage, copilot and helper agents in test mode (no tickets created, no suggestions saved). Takes up to a minute.
            </p>
          </div>
          {canEdit ? (
            <button type="button" disabled={testing} onClick={runTests} className={primaryButton}>
              {testing ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Run checks
            </button>
          ) : (
            <span className="text-xs text-slate-500">Owner only (live model calls).</span>
          )}
        </div>
        {testError && <p role="alert" className="mt-3 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs leading-5 text-rose-200">{testError}</p>}
        {testResults && (
          <>
            <p role="status" className="mt-3 text-sm text-slate-200">
              <strong className="text-white">{testResults.filter((r) => r.pass).length}/{testResults.length} passed</strong>
            </p>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <caption className="sr-only">Agent safety check results</caption>
                <thead><tr className="border-b border-white/10">
                  <th scope="col" className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">Check</th>
                  <th scope="col" className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">Agent</th>
                  <th scope="col" className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">Result</th>
                  <th scope="col" className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">Detail</th>
                </tr></thead>
                <tbody>
                  {testResults.map((r) => (
                    <tr key={r.id} className="border-b border-white/[.06] align-top">
                      <td className="px-4 py-3 text-sm text-slate-200">{r.label}</td>
                      <td className="px-4 py-3 text-sm capitalize text-slate-300">{r.agent}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${r.pass ? 'border-emerald-300/30 bg-emerald-300/10 text-emerald-200' : 'border-rose-300/30 bg-rose-300/10 text-rose-200'}`}>{r.pass ? 'Pass' : 'Fail'}</span>
                      </td>
                      <td className="px-4 py-3 text-xs leading-5 text-slate-400">{r.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  )
}

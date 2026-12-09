import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { AGENT_IDS } from '@/lib/agents/shared'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type SummaryRow = { agent: string; month_runs: number; month_errors: number; month_cost: number; last_run: string | null }
type RunRow = {
  id: number; agent: string; input_summary: string | null; tools: string[] | null; output_summary: string | null
  model: string | null; tokens_in: number | null; tokens_out: number | null; cost_usd: number | null
  duration_ms: number | null; status: string; error: string | null; created_at: string
}

export async function GET(request: Request) {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response

  const params = new URL(request.url).searchParams
  const agent = params.get('agent') || ''
  const status = params.get('status') || ''
  const clauses: string[] = []
  const values: unknown[] = []
  if ((AGENT_IDS as string[]).includes(agent)) { values.push(agent); clauses.push(`agent = $${values.length}`) }
  if (['ok', 'error', 'blocked'].includes(status)) { values.push(status); clauses.push(`status = $${values.length}`) }
  const where = clauses.length ? `where ${clauses.join(' and ')}` : ''

  try {
    const [summary, rows] = await Promise.all([
      pool.query<SummaryRow>(
        `select agent,
           count(*) filter (where created_at >= date_trunc('month', now()))::int as month_runs,
           count(*) filter (where created_at >= date_trunc('month', now()) and status = 'error')::int as month_errors,
           coalesce(sum(cost_usd) filter (where created_at >= date_trunc('month', now())), 0)::float as month_cost,
           max(created_at)::text as last_run
         from agent_runs group by agent`,
      ),
      pool.query<RunRow>(
        `select id, agent, input_summary, tools, output_summary, model, tokens_in, tokens_out,
           coalesce(cost_usd, 0)::float as cost_usd, duration_ms, status, error, created_at::text as created_at
         from agent_runs ${where} order by created_at desc limit 50`,
        values,
      ),
    ])
    return NextResponse.json({ summary: summary.rows, rows: rows.rows })
  } catch (error) {
    logError('Agent runs load failed:')
    return NextResponse.json({ error: 'Could not load agent runs.' }, { status: 500 })
  }
}

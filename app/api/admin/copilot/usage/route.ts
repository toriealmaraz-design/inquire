import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Summary = { runs: number; errors: number; tokens_in: number; tokens_out: number; cost_usd: number }
type FeedbackRow = { id: number; question: string; answer: string | null; rating: string; reason: string | null; created_at: string }

/** Copilot usage for the Agents page: monthly runs/cost plus thumbs-down & reported answers. */
export async function GET() {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response

  const [summary, counts, reported] = await Promise.all([
    pool.query<Summary>(
      `select count(*)::int as runs,
         count(*) filter (where status = 'error')::int as errors,
         coalesce(sum(tokens_in), 0)::int as tokens_in,
         coalesce(sum(tokens_out), 0)::int as tokens_out,
         coalesce(sum(cost_usd) filter (where created_at >= date_trunc('month', now())), 0)::float as cost_usd
       from agent_runs where agent = 'copilot' and created_at >= date_trunc('month', now())`,
    ),
    pool.query<{ rating: string; n: number }>(
      `select rating, count(*)::int as n from copilot_feedback where created_at >= date_trunc('month', now()) group by rating`,
    ),
    pool.query<FeedbackRow>(
      `select id, question, answer, rating, reason, created_at::text as created_at
       from copilot_feedback where rating in ('report', 'thumbs_down')
       order by created_at desc limit 10`,
    ),
  ])

  const byRating = Object.fromEntries(counts.rows.map((r) => [r.rating, r.n]))
  const up = Number(byRating.thumbs_up || 0)
  const down = Number(byRating.thumbs_down || 0)
  return NextResponse.json({
    summary: summary.rows[0] ?? { runs: 0, errors: 0, tokens_in: 0, tokens_out: 0, cost_usd: 0 },
    thumbsUp: up,
    thumbsDown: down,
    thumbsDownRate: up + down > 0 ? Math.round((down / (up + down)) * 100) : 0,
    reported: reported.rows,
  })
}

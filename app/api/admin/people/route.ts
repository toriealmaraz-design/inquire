import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type PersonRow = {
  id: number
  name: string
  email: string
  role: string | null
  status: string
  field: string | null
  created_at: string
  referrer_status: string
  worker_status: string
  commission_rate_percent: string | null
  specialist_rate_percent: string | null
  active_tickets: number
  worker_earnings_ghs: number
  referral_count: number
  paid_referrals: number
  referral_earnings_ghs: number
  ratings_count: number
  avg_rating: number | null
  nominated_at: string | null
  nomination_reason: string | null
}

const FULL_QUERY = `
  select u.id, u.name, u.email, u.role, u.status, u.field, u.created_at::text as created_at,
    u.referrer_status, u.worker_status,
    u.commission_rate_percent::text as commission_rate_percent,
    u.specialist_rate_percent::text as specialist_rate_percent,
    u.nominated_at::text as nominated_at,
    u.nomination_reason,
    (select count(*)::int from submissions s where s.assigned_to = u.id and s.paid_at is null
      and coalesce(s.status, '') !~* 'delivered|complete|paid|cancel') as active_tickets,
    (select coalesce(sum(s.specialist_fee_ghs), 0)::float from submissions s
      where s.assigned_to = u.id and s.paid_at is not null) as worker_earnings_ghs,
    (select count(*)::int from submissions s where s.referred_by = u.id) as referral_count,
    (select count(*)::int from submissions s where s.referred_by = u.id and s.paid_at is not null) as paid_referrals,
    (select greatest(coalesce(sum(s.referral_commission_ghs) filter (where s.paid_at is not null), 0)
      - coalesce(sum(s.refund_amount_ghs) filter (where s.paid_at is not null and s.refund_status in ('refunded', 'disputed')), 0), 0)::float
      from submissions s where s.referred_by = u.id) as referral_earnings_ghs,
    (select count(*)::int from ticket_ratings r join submissions s2 on s2.id = r.submission_id where s2.assigned_to = u.id) as ratings_count,
    (select coalesce(round(avg(r.rating)::numeric, 2), 0)::float from ticket_ratings r
      join submissions s3 on s3.id = r.submission_id where s3.assigned_to = u.id) as avg_rating
  from users u
  order by u.created_at desc
  limit 500`

/**
 * People list. Falls back to a degraded payload (core columns + best-effort
 * aggregates) when newer SQL sections (§16/§17/§19) are not applied yet,
 * so the tab still loads and the panel can say exactly what is missing.
 */
export async function GET() {
  const allowed = await guard('manage_users')
  if (!allowed.ok) return allowed.response

  try {
    const result = await pool.query<PersonRow>(FULL_QUERY)
    return NextResponse.json({ rows: result.rows })
  } catch (fullError) {
    const missing = String((fullError as Error)?.message || fullError).slice(0, 300)
    logError('People full query failed, using degraded fallback:')
    try {
      const base = await pool.query<{ id: number; name: string; email: string; role: string | null; status: string; field: string | null; created_at: string }>(
        `select id, name, email, role, status, field, created_at::text as created_at from users order by created_at desc limit 500`,
      )
      const [workerAgg, referralAgg, ratingsAgg] = await Promise.all([
        pool.query<{ uid: number; active: number; fees: number }>(
          `select assigned_to as uid,
             count(*) filter (where paid_at is null and coalesce(status, '') !~* 'delivered|complete|paid|cancel')::int as active,
             coalesce(sum(specialist_fee_ghs) filter (where paid_at is not null), 0)::float as fees
           from submissions where assigned_to is not null group by 1`,
        ).catch(() => ({ rows: [] as { uid: number; active: number; fees: number }[] })),
        pool.query<{ uid: number; referrals: number; paid_referrals: number; earnings: number }>(
          `select referred_by as uid, count(*)::int as referrals,
             count(*) filter (where paid_at is not null)::int as paid_referrals,
             coalesce(sum(referral_commission_ghs) filter (where paid_at is not null), 0)::float as earnings
           from submissions where referred_by is not null group by 1`,
        ).catch(() => ({ rows: [] as { uid: number; referrals: number; paid_referrals: number; earnings: number }[] })),
        pool.query<{ uid: number; ratings_count: number; avg_rating: number }>(
          `select s.assigned_to as uid, count(*)::int as ratings_count,
             coalesce(round(avg(r.rating)::numeric, 2), 0)::float as avg_rating
           from ticket_ratings r join submissions s on s.id = r.submission_id
           where s.assigned_to is not null group by 1`,
        ).catch(() => ({ rows: [] as { uid: number; ratings_count: number; avg_rating: number }[] })),
      ])
      const workerById = new Map(workerAgg.rows.map((r) => [r.uid, r]))
      const referralById = new Map(referralAgg.rows.map((r) => [r.uid, r]))
      const ratingsById = new Map(ratingsAgg.rows.map((r) => [r.uid, r]))

      const rows: PersonRow[] = base.rows.map((u) => ({
        ...u,
        referrer_status: 'none',
        worker_status: 'none',
        commission_rate_percent: null,
        specialist_rate_percent: null,
        active_tickets: workerById.get(u.id)?.active ?? 0,
        worker_earnings_ghs: workerById.get(u.id)?.fees ?? 0,
        referral_count: referralById.get(u.id)?.referrals ?? 0,
        paid_referrals: referralById.get(u.id)?.paid_referrals ?? 0,
        referral_earnings_ghs: referralById.get(u.id)?.earnings ?? 0,
        ratings_count: ratingsById.get(u.id)?.ratings_count ?? 0,
        avg_rating: ratingsById.get(u.id)?.avg_rating ?? null,
        nominated_at: null,
        nomination_reason: null,
      }))
      return NextResponse.json({ rows, degraded: true, missing })
    } catch (fallbackError) {
      logError('People fallback also failed:')
      return NextResponse.json({
        error: 'Could not load people.',
        detail: String((fallbackError as Error)?.message || fallbackError).slice(0, 300),
      }, { status: 500 })
    }
  }
}

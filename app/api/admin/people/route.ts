import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'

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
}

/** People list: modes + status, earnings, referrals, active tickets, ratings. */
export async function GET() {
  const allowed = await guard('manage_users')
  if (!allowed.ok) return allowed.response

  const result = await pool.query<PersonRow>(`
    select u.id, u.name, u.email, u.role, u.status, u.field, u.created_at::text as created_at,
      u.referrer_status, u.worker_status,
      u.commission_rate_percent::text as commission_rate_percent,
      u.specialist_rate_percent::text as specialist_rate_percent,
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
    limit 500`)
  return NextResponse.json({ rows: result.rows })
}

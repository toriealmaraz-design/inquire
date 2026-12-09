import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const allowed = await guard('view_reports')
  if (!allowed.ok) return allowed.response

  try {
    const [overall, bySpecialist, byLane, recent] = await Promise.all([
      pool.query<{ ratings: number; average: number }>(
        `select count(*)::int as ratings, coalesce(round(avg(rating)::numeric, 2), 0)::float as average from ticket_ratings`,
      ),
      pool.query<{ specialist: string; ratings: number; average: number }>(
        `select coalesce(u.name, 'Unassigned') as specialist, count(*)::int as ratings,
           coalesce(round(avg(r.rating)::numeric, 2), 0)::float as average
         from ticket_ratings r
         join submissions s on s.id = r.submission_id
         left join users u on u.id = s.assigned_to
         group by 1 order by average desc, ratings desc`,
      ),
      pool.query<{ lane: string; ratings: number; average: number }>(
        `select s.category as lane, count(*)::int as ratings,
           coalesce(round(avg(r.rating)::numeric, 2), 0)::float as average
         from ticket_ratings r
         join submissions s on s.id = r.submission_id
         group by 1 order by average desc, ratings desc`,
      ),
      pool.query<{ ticket_id: string; rating: number; comment: string | null; created_at: string }>(
        `select s.ticket_id, r.rating, r.comment, r.created_at::text as created_at
         from ticket_ratings r join submissions s on s.id = r.submission_id
         where r.comment is not null and trim(r.comment) <> ''
         order by r.created_at desc limit 20`,
      ),
    ])
    return NextResponse.json({
      overall: overall.rows[0] ?? { ratings: 0, average: 0 },
      bySpecialist: bySpecialist.rows,
      byLane: byLane.rows,
      recent: recent.rows,
    })
  } catch (error) {
    logError('Ratings report failed:')
    return NextResponse.json({ error: 'Could not load ratings.' }, { status: 500 })
  }
}

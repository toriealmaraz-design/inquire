import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

export async function GET() {
  const allowed = await guard('view_specialists')
  if (!allowed.ok) return allowed.response

  try {
    const result = await pool.query(`
      select u.id, u.name, u.email, u.avatar,
        count(s.id) filter (where s.paid_at is null and coalesce(s.status, '') !~* 'delivered|complete|paid|cancel')::int as active_tickets,
        count(s.id) filter (where s.paid_at is not null)::int as completed_tickets,
        count(s.id) filter (where s.paid_at is not null and s.due_at is not null and s.paid_at <= s.due_at)::int as on_time_tickets,
        coalesce(round(100.0 * count(s.id) filter (where s.paid_at is not null and s.due_at is not null and s.paid_at <= s.due_at)
          / nullif(count(s.id) filter (where s.paid_at is not null and s.due_at is not null), 0), 1), 0)::float as on_time_rate,
        coalesce(sum(s.price_ghs) filter (where s.paid_at is not null), 0)::text as revenue_ghs,
        count(s.id) filter (where s.due_at < now() and s.paid_at is null)::int as overdue_tickets
      from users u
      left join submissions s on s.assigned_to = u.id
      where u.role = 'field_specialist' and u.status = 'active'
      group by u.id, u.name, u.email, u.avatar
      order by active_tickets desc, u.name
    `)
    return NextResponse.json({ rows: result.rows })
  } catch (error) {
    logError('Specialists load failed:')
    return NextResponse.json({ error: 'Could not load specialist workload.' }, { status: 500 })
  }
}

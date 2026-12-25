import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { alertLevel, hoursUntil } from '@/lib/deadlines'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

const EFFECTIVE_DUE = `coalesce(s.due_at, s.created_at + case
  when coalesce(s.urgency, '') ilike '%6 hour%' then interval '6 hours'
  when coalesce(s.urgency, '') ilike '%24 hour%' then interval '24 hours'
  when coalesce(s.urgency, '') ilike '%48 hour%' then interval '48 hours'
  else interval '96 hours' end)`

export async function GET() {
  const allowed = await guard('view_assigned_tickets')
  if (!allowed.ok) return allowed.response
  const { user, principal } = allowed

  try {
    const params: unknown[] = []
    const ownerOnly = principal === 'specialist' ? `and s.assigned_to = $${params.push(user.id)}` : ''
    const result = await pool.query(
      `select s.id, s.ticket_id, s.title, s.service_type, s.status, s.urgency,
        s.assigned_to, u.name as assignee_name, ${EFFECTIVE_DUE} as effective_due
       from submissions s left join users u on u.id = s.assigned_to
       where s.paid_at is null
         and coalesce(s.status, '') !~* 'delivered|complete|paid|cancel'
         and ${EFFECTIVE_DUE} < now() + interval '24 hours'
         ${ownerOnly}
       order by ${EFFECTIVE_DUE} asc
       limit 100`,
      params,
    )

    const rows = result.rows.map((row) => {
      const hours = hoursUntil(row.effective_due)
      return { ...row, hours_left: hours, level: alertLevel(hours) }
    })
    return NextResponse.json({
      overdue: rows.filter((row) => row.level === 'overdue'),
      critical: rows.filter((row) => row.level === 'critical'),
      warning: rows.filter((row) => row.level === 'warning'),
      rows,
    })
  } catch (error) {
    logError('Alerts load failed:')
    return NextResponse.json({ error: 'Could not load deadline alerts.' }, { status: 500 })
  }
}

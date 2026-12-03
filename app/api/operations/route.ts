import { NextResponse } from 'next/server'
import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { getStaffUser, isAdmin } from '@/lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const one = async <T,>(query: ReturnType<typeof sql>) => ((await db.execute(query)).rows[0] || {}) as T
const many = async <T,>(query: ReturnType<typeof sql>) => (await db.execute(query)).rows as T[]
// Intake stores turnaround tiers, not explicit due dates; use Standard's five-day upper bound.
const deadlineSql = sql`coalesce(s.created_at, timezone('UTC', now())) + case
  when s.urgency = '24-Hour Priority' then interval '24 hours'
  when s.urgency = '48-Hour' then interval '48 hours'
  else interval '5 days'
end`

export async function GET() {
  const user = await getStaffUser()
  if (!user || !isAdmin(user.role)) {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 })
  }

  try {
    const [metrics, daily, lanes, tickets] = await Promise.all([
      one<Record<string, number | string | null>>(sql`
        with clock as (
          select timezone('UTC', now()) as now,
            date_trunc('week', timezone('UTC', now())) as week_start
        )
        select
          count(*) filter (
            where s.paid_at is null and s.status is distinct from 'Delivered'
              and ${deadlineSql} <= clock.now + interval '24 hours'
          )::int as at_risk,
          count(*) filter (
            where s.created_at <= clock.now - interval '7 days'
              and (s.paid_at is null or s.paid_at > clock.now - interval '7 days')
              and s.status is distinct from 'Delivered'
              and ${deadlineSql} <= clock.now - interval '6 days'
          )::int as at_risk_previous,
          coalesce(sum(s.price_ghs) filter (where s.paid_at >= clock.week_start), 0) as revenue_week,
          coalesce(sum(s.price_ghs) filter (
            where s.paid_at >= clock.week_start - interval '7 days'
              and s.paid_at < clock.week_start
          ), 0) as revenue_previous,
          count(*) filter (where s.assigned_at >= clock.week_start and s.price_ghs is not null)::int as quoted_week,
          count(*) filter (where s.assigned_at >= clock.week_start and s.price_ghs is not null and s.paid_at is not null)::int as converted_week,
          count(*) filter (
            where s.assigned_at >= clock.week_start - interval '7 days'
              and s.assigned_at < clock.week_start and s.price_ghs is not null
          )::int as quoted_previous,
          count(*) filter (
            where s.assigned_at >= clock.week_start - interval '7 days'
              and s.assigned_at < clock.week_start and s.price_ghs is not null and s.paid_at is not null
          )::int as converted_previous,
          round((avg(extract(epoch from (s.paid_at - s.created_at)) / 3600)
            filter (where s.paid_at >= clock.week_start))::numeric, 1) as turnaround_week,
        from submissions s cross join clock
      `),
      many<{ day: string; briefs: number }>(sql`
        select to_char(days.day, 'YYYY-MM-DD') as day, count(s.id)::int as briefs
        from generate_series(
          (timezone('UTC', now())::date - interval '29 days')::date,
          timezone('UTC', now())::date,
          interval '1 day'
        ) as days(day)
        left join submissions s on s.created_at::date = days.day
        group by days.day
        order by days.day
      `),
      many<{ lane: string; count: number }>(sql`
        select case lower(s.category)
          when 'academic' then 'Academic'
          when 'media' then 'Media'
          when 'systems' then 'Technical'
          else initcap(s.category)
        end as lane,
        count(*)::int as count
        from submissions s
        where s.paid_at is null and s.status is distinct from 'Delivered'
        group by s.category
        order by count desc
      `),
      many<{
        ticket_id: string
        category: string
        specialist: string | null
        quote: string | null
        status: string | null
        assigned_to: number | null
        deadline: Date | string
      }>(sql`
        select s.ticket_id, s.category, u.name as specialist, s.price_ghs as quote,
          s.status, s.assigned_to, ${deadlineSql} as deadline
        from submissions s
        left join users u on u.id = s.assigned_to
        where s.paid_at is null
        order by ${deadlineSql} asc
        limit 100
      `),
    ])

    const number = (value: unknown) => Number(value || 0)
    const pct = (converted: unknown, quoted: unknown) => {
      const total = number(quoted)
      return total ? Math.round((number(converted) / total) * 100) : null
    }
    const now = Date.now()
    const activeTickets = tickets.map((ticket) => {
      const dueAt = new Date(ticket.deadline).getTime()
      const status = (ticket.status || '').toLowerCase()
      const delivered = status === 'delivered'
      const overdue = !delivered && dueAt < now
      const dueSoon = !delivered && !overdue && dueAt <= now + 24 * 60 * 60 * 1000
      return {
        ticketId: ticket.ticket_id,
        lane: ticket.category.toLowerCase() === 'systems' ? 'Technical' : ticket.category[0].toUpperCase() + ticket.category.slice(1),
        specialist: ticket.specialist || 'Unassigned',
        quote: ticket.quote === null ? null : number(ticket.quote),
        deadline: new Date(ticket.deadline).toISOString(),
        status: delivered ? 'Delivered' : overdue ? 'Overdue' : dueSoon ? 'Due soon' : ticket.assigned_to ? 'In progress' : 'Awaiting quote',
        overdue,
      }
    })

    return NextResponse.json({
      metrics: {
        atRisk: number(metrics.at_risk),
        atRiskPrevious: number(metrics.at_risk_previous),
        revenueWeek: number(metrics.revenue_week),
        revenuePrevious: number(metrics.revenue_previous),
        conversionWeek: pct(metrics.converted_week, metrics.quoted_week),
        conversionPrevious: pct(metrics.converted_previous, metrics.quoted_previous),
        turnaroundWeek: metrics.turnaround_week === null ? null : number(metrics.turnaround_week),
      },
      daily: daily.map((item) => ({ day: item.day, briefs: number(item.briefs) })),
      lanes: lanes.map((item) => ({ lane: item.lane, count: number(item.count) })),
      tickets: activeTickets,
      updatedAt: new Date().toISOString(),
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('Operations dashboard fetch failed:', error)
    return NextResponse.json({ error: "Couldn't load tickets" }, { status: 500 })
  }
}

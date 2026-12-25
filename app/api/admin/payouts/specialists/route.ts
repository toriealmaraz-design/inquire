import { NextResponse } from 'next/server'
import { and, inArray, isNotNull, isNull } from 'drizzle-orm'
import { pool } from '@/lib/db'
import { db } from '@/lib/db'
import { submissions } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { csvDownload, csvText, isoDate } from '@/lib/report-range'
import { notifyIfPref } from '@/lib/notify'
import { actorKeyFor, runIdempotent } from '@/lib/idempotency'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Row = { specialist_id: number; specialist: string; tickets: number; total_fee: number; ticket_ids: number[] }

function mondayOf(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`)
  const shift = (date.getUTCDay() + 6) % 7
  date.setUTCDate(date.getUTCDate() - shift)
  return date.toISOString().slice(0, 10)
}

const UNPAID = `
  with unpaid as (
    select s.id, s.assigned_to, u.name as specialist, s.specialist_fee_ghs::float as fee, s.paid_at
    from submissions s join users u on u.id = s.assigned_to
    where s.assigned_to is not null and s.specialist_fee_ghs is not null and s.specialist_fee_ghs > 0
      and s.payout_reference is null and s.paid_at is not null
  )`

export async function GET(request: Request) {
  const allowed = await guard('record_payments')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const params = new URL(request.url).searchParams
  const weekInput = isoDate(params.get('week'), new Date())
  const weekStart = mondayOf(weekInput)
  const weekEnd = new Date(`${weekStart}T00:00:00Z`)
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 6)
  const weekEndIso = weekEnd.toISOString().slice(0, 10)
  const format = params.get('format') === 'csv' ? 'csv' : 'json'

  try {
    const [week, allTime] = await Promise.all([
      pool.query<Row>(
        `${UNPAID}
         select assigned_to as specialist_id, specialist, count(*)::int as tickets,
           coalesce(sum(fee), 0)::float as total_fee, array_agg(id order by paid_at) as ticket_ids
         from unpaid where paid_at >= $1::date and paid_at < ($1::date + interval '7 days')
         group by 1, 2 order by total_fee desc`,
        [weekStart],
      ),
      pool.query<Row>(
        `${UNPAID}
         select assigned_to as specialist_id, specialist, count(*)::int as tickets,
           coalesce(sum(fee), 0)::float as total_fee, array_agg(id order by paid_at) as ticket_ids
         from unpaid group by 1, 2 order by total_fee desc`,
        [],
      ),
    ])

    if (format === 'csv') {
      await audit({ actor: user, action: 'report.export', entity: 'report', entityId: 'specialist-payouts', detail: { weekStart, rows: week.rows.length }, request })
      return csvDownload(`gemini-nexus-specialist-payouts-${weekStart}.csv`, csvText(
        ['Specialist', 'Tickets', 'Unpaid this week (GHS)'],
        week.rows.map((r) => [r.specialist, r.tickets, r.total_fee]),
      ))
    }

    return NextResponse.json({
      weekStart,
      weekEnd: weekEndIso,
      rows: week.rows,
      allTime: allTime.rows,
      totalFee: week.rows.reduce((sum, r) => sum + Number(r.total_fee || 0), 0),
    })
  } catch (error) {
    logError('Specialist payouts failed:')
    return NextResponse.json({ error: 'Could not load specialist payouts.' }, { status: 500 })
  }
}

async function handleMarkSpecialistPayouts(request: Request) {
  const allowed = await guard('record_payments')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const body = await request.json().catch(() => null)
  const ids: number[] = Array.isArray(body?.ticketIds)
    ? body.ticketIds.map(Number).filter((id: number) => Number.isInteger(id) && id > 0).slice(0, 500)
    : []
  if (!ids.length) return NextResponse.json({ error: 'Select at least one ticket to mark paid.' }, { status: 400 })
  const reference = typeof body?.reference === 'string' && body.reference.trim()
    ? body.reference.trim().slice(0, 120)
    : `PAYOUT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`

  try {
    const updated = await db
      .update(submissions)
      .set({ payoutReference: reference, settlementDate: new Date() })
      .where(and(inArray(submissions.id, ids), isNull(submissions.payoutReference), isNotNull(submissions.specialistFeeGhs)))
      .returning({ id: submissions.id, amount: submissions.specialistFeeGhs, assignedTo: submissions.assignedTo })
    const totalGhs = updated.reduce((sum, r) => sum + Number(r.amount || 0), 0)
    const totalsByUser = new Map<number, number>()
    for (const r of updated) if (r.assignedTo) totalsByUser.set(r.assignedTo, (totalsByUser.get(r.assignedTo) || 0) + Number(r.amount || 0))
    for (const [uid, total] of totalsByUser) {
      await notifyIfPref(uid, 'payoutSent', {
        title: 'Specialist payout sent',
        body: `GHS ${total.toFixed(2)} settled (${reference})`,
        url: '/dashboard?tab=Reports',
        tag: 'payout',
      })
    }
    await audit({
      actor: user,
      action: 'specialist_payout.mark_paid',
      entity: 'submission',
      entityId: ids.join(','),
      detail: { count: updated.length, totalGhs, reference },
      request,
    })
    return NextResponse.json({ updated: updated.length, totalGhs, reference })
  } catch (error) {
    logError('Mark specialist payout paid failed:')
    return NextResponse.json({ error: 'Could not mark these payouts as paid.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const payload = await request.clone().json().catch(() => null)
  const actorKey = await actorKeyFor(request, true)
  return runIdempotent(request, {
    scope: 'payouts.specialists',
    actorKey,
    payload,
    execute: () => handleMarkSpecialistPayouts(request),
  })
}

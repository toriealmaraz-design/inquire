import { NextResponse } from 'next/server'
import { inArray } from 'drizzle-orm'
import { pool, db } from '@/lib/db'
import { submissions, ticketRatings } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { hasGranular, loadEffectivePermissions } from '@/lib/authz-db'
import { audit } from '@/lib/audit'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Erase a client's personal details and brief text by anonymized code.
 * Aggregate numbers (status, price, dates, lane) are kept. The client
 * must type the code exactly to confirm; the action is audit-logged
 * with the code only — never the contact itself.
 */
export async function POST(request: Request) {
  const allowed = await guard('manage_tickets')
  if (!allowed.ok) return allowed.response
  const { user } = allowed
  const perms = await loadEffectivePermissions(user.id, user.role)
  if (perms && !hasGranular(perms, 'clients.delete_data')) {
    return NextResponse.json({ error: 'Your role does not allow this action.' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  const clientCode = typeof body?.clientCode === 'string' ? body.clientCode.trim().toUpperCase() : ''
  const confirm = typeof body?.confirm === 'string' ? body.confirm.trim().toUpperCase() : ''
  if (!/^CL-[0-9A-F]{8}$/.test(clientCode)) {
    return NextResponse.json({ error: 'Provide a valid client code (CL-XXXXXXXX).' }, { status: 400 })
  }
  if (confirm !== clientCode) {
    return NextResponse.json({ error: 'Type the client code exactly to confirm.' }, { status: 400 })
  }

  try {
    const found = await pool.query<{ id: number }>(
      `select s.id from submissions s
       where 'CL-' || upper(substr(md5(coalesce(nullif(trim(s.client_contact), ''), 'unknown-' || s.id)), 1, 8)) = $1`,
      [clientCode],
    )
    const ids = found.rows.map((r) => r.id)
    if (!ids.length) {
      return NextResponse.json({ error: 'No tickets found for that client code. It may already have been deleted.' }, { status: 404 })
    }

    await db
      .update(submissions)
      .set({
        clientContact: 'Anonymized',
        briefDetails: '[removed]',
        title: 'Brief (details removed)',
        handoffNote: null,
      })
      .where(inArray(submissions.id, ids))
    await db.update(ticketRatings).set({ comment: null }).where(inArray(ticketRatings.submissionId, ids))

    await audit({
      actor: user,
      action: 'client_data.delete',
      entity: 'client',
      entityId: clientCode,
      detail: { clientCode, tickets: ids.length },
      request,
    })
    return NextResponse.json({ updated: ids.length, clientCode })
  } catch (error) {
    logError('Client data delete failed:')
    return NextResponse.json({ error: 'Could not delete this client’s data.' }, { status: 500 })
  }
}

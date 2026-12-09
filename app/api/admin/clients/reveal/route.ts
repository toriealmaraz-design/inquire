import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

const CODE = `'CL-' || upper(substr(md5(coalesce(nullif(trim(s.client_contact), ''), 'unknown-' || s.id)), 1, 8))`

export async function POST(request: Request) {
  const allowed = await guard('reveal_contacts')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const body = await request.json().catch(() => null)
  const code = typeof body?.code === 'string' ? body.code.trim().slice(0, 20).toUpperCase() : ''
  if (!/^CL-[A-F0-9]{8}$/.test(code)) return NextResponse.json({ error: 'Invalid client code.' }, { status: 400 })

  try {
    const contact = await pool.query(
      `select max(s.client_contact) as contact,
        count(*)::int as ticket_count, coalesce(sum(s.price_ghs), 0)::text as total_value_ghs,
        min(s.created_at) as first_ticket_at, max(s.created_at) as last_ticket_at
       from submissions s where ${CODE} = $1`,
      [code],
    )
    if (!contact.rows[0]?.contact) {
      return NextResponse.json({ error: 'No contact is stored for this client.' }, { status: 404 })
    }
    const tickets = await pool.query(
      `select s.id, s.ticket_id, s.category, s.service_type, s.title, s.status,
        s.price_ghs::text as price_ghs, s.paid_at, s.created_at
       from submissions s where ${CODE} = $1 order by s.created_at desc limit 100`,
      [code],
    )

    // Revealing contact details is a sensitive action: log who, when, and from where.
    await audit({
      actor: user,
      action: 'client.reveal',
      entity: 'client',
      entityId: code,
      detail: { ticketIds: tickets.rows.map((row) => row.ticket_id) },
      request,
    })

    return NextResponse.json({ contact: contact.rows[0], tickets: tickets.rows })
  } catch (error) {
    logError('Client reveal failed:')
    return NextResponse.json({ error: 'Could not reveal this client.' }, { status: 500 })
  }
}

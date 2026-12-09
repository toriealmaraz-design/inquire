import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { getStaffUser } from '@/lib/auth'
import { principalOf } from '@/lib/authz'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type TicketHit = { id: number; ticket_id: string; title: string | null; service_type: string; status: string | null; category: string }
type ClientHit = { code: string; tickets: number }

/** Staff search for the command palette: tickets (own only for specialists) + anonymized clients. */
export async function GET(request: Request) {
  const user = await getStaffUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.', code: 'unauthenticated' }, { status: 401 })
  const principal = principalOf(user.role)
  if (principal === 'none') return NextResponse.json({ error: 'Staff access required.' }, { status: 403 })

  const q = (new URL(request.url).searchParams.get('q') || '').trim().slice(0, 80)
  if (q.length < 2) return NextResponse.json({ tickets: [], clients: [] })

  const scope = principal === 'specialist' ? `and assigned_to = ${Number(user.id)}` : ''
  const like = `%${q}%`
  try {
    const [tickets, clients] = await Promise.all([
      pool.query<TicketHit>(
        `select id, ticket_id, title, service_type, status, category
         from submissions
         where (${scope ? `${scope.slice(4)} and` : ''} (ticket_id ilike $1 or coalesce(title, '') ilike $1 or service_type ilike $1))
         order by created_at desc limit 8`,
        [like],
      ),
      pool.query<ClientHit>(
        `select code, count(*)::int as tickets from (
           select 'CL-' || upper(substr(md5(coalesce(nullif(trim(client_contact), ''), 'unknown-' || id)), 1, 8)) as code, client_contact
           from submissions
           where client_contact is not null and trim(client_contact) <> '' ${scope}
         ) s
         where code = $1 or client_contact ilike $2
         group by code order by tickets desc limit 8`,
        [q.toUpperCase(), like],
      ),
    ])

    return NextResponse.json({
      tickets: tickets.rows.map((t) => ({
        id: `ticket-${t.id}`,
        label: `${t.ticket_id} — ${t.title || t.service_type}`,
        hint: `${t.status || 'Open'} · ${t.category}`,
        href: '/dashboard?tab=Tickets',
      })),
      clients: clients.rows.map((c) => ({
        id: `client-${c.code}`,
        label: c.code,
        hint: `${c.tickets} ticket${c.tickets === 1 ? '' : 's'}`,
        href: `/dashboard?tab=Clients&q=${encodeURIComponent(c.code)}`,
      })),
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    logError('Admin search failed:')
    return NextResponse.json({ error: 'Search failed.' }, { status: 500 })
  }
}

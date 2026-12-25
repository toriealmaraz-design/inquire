import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

const CODE = `'CL-' || upper(substr(md5(coalesce(nullif(trim(s.client_contact), ''), 'unknown-' || s.id)), 1, 8))`

export async function GET(request: Request) {
  const allowed = await guard('view_clients')
  if (!allowed.ok) return allowed.response

  const params = new URL(request.url).searchParams
  const q = (params.get('q') || '').trim().slice(0, 120)
  const status = (params.get('status') || '').trim().slice(0, 40)
  const limit = Math.min(200, Math.max(1, Number(params.get('limit') || 100)))
  const offset = Math.max(0, Number(params.get('offset') || 0))

  const clauses = ['true']
  const values: unknown[] = []
  if (q) {
    values.push(`%${q}%`)
    clauses.push(`(s.client_contact ilike $${values.length} or s.ticket_id ilike $${values.length} or s.title ilike $${values.length})`)
  }
  if (status) {
    values.push(status)
    clauses.push(`s.status = $${values.length}`)
  }
  const where = clauses.join(' and ')

  try {
    const grouped = `select ${CODE} as client_code, s.client_contact, s.price_ghs, s.created_at, s.status
      from submissions s where ${where}`
    const [rows, count] = await Promise.all([
      pool.query(
        `with grouped as (${grouped})
         select client_code, max(client_contact) is not null as has_contact,
           count(*)::int as ticket_count, coalesce(sum(price_ghs), 0)::text as total_value_ghs,
           min(created_at) as first_ticket_at, max(created_at) as last_ticket_at
         from grouped group by client_code
         order by max(created_at) desc nulls last limit $${values.length + 1} offset $${values.length + 2}`,
        [...values, limit, offset],
      ),
      pool.query(`select count(distinct client_code)::int as count from (${grouped}) x`, values),
    ])
    return NextResponse.json({ rows: rows.rows, total: Number(count.rows[0]?.count ?? 0) })
  } catch (error) {
    logError('Clients list failed:')
    return NextResponse.json({ error: 'Could not load clients.' }, { status: 500 })
  }
}

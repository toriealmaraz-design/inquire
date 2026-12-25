import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const allowed = await guard('view_audit')
  if (!allowed.ok) return allowed.response

  const params = new URL(request.url).searchParams
  const limit = Math.min(200, Math.max(1, Number(params.get('limit') || 50)))
  const offset = Math.max(0, Number(params.get('offset') || 0))
  const action = (params.get('action') || '').trim().slice(0, 80)
  const actor = (params.get('actor') || '').trim().slice(0, 120)
  const from = params.get('from')
  const to = params.get('to')

  const clauses: string[] = []
  const values: unknown[] = []
  if (action) {
    values.push(`%${action}%`)
    clauses.push(`action ilike $${values.length}`)
  }
  if (actor) {
    values.push(`%${actor}%`)
    clauses.push(`(actor_email ilike $${values.length} or actor_role ilike $${values.length})`)
  }
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    values.push(from)
    clauses.push(`created_at >= $${values.length}::date`)
  }
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    values.push(to)
    clauses.push(`created_at < ($${values.length}::date + interval '1 day')`)
  }
  const where = clauses.length ? `where ${clauses.join(' and ')}` : ''

  try {
    const [rows, count] = await Promise.all([
      pool.query(
        `select id, actor_email, actor_role, action, entity, entity_id, detail, ip, user_agent, created_at
         from audit_logs ${where} order by created_at desc limit $${values.length + 1} offset $${values.length + 2}`,
        [...values, limit, offset],
      ),
      pool.query(`select count(*)::int as count from audit_logs ${where}`, values),
    ])
    return NextResponse.json({ rows: rows.rows, total: Number(count.rows[0]?.count ?? 0) })
  } catch (error) {
    logError('Audit load failed:')
    return NextResponse.json({ error: 'Could not load the audit log.' }, { status: 500 })
  }
}

import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Row = {
  id: number
  agent: string
  kind: string
  submission_id: number
  ticket_id: string
  status: string
  lane: string | null
  complexity: string | null
  specialist_name: string | null
  price_low: number | null
  price_high: number | null
  integrity_flag: boolean | null
  created_at: string
}

export async function GET() {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response
  try {
    const result = await pool.query<Row>(
      `select a.id, a.agent, a.kind, a.submission_id, s.ticket_id, a.status,
         a.payload->>'lane' as lane,
         a.payload->>'complexity' as complexity,
         a.payload->>'specialistName' as specialist_name,
         (a.payload->>'priceLow')::float as price_low,
         (a.payload->>'priceHigh')::float as price_high,
         coalesce((a.payload->>'integrityFlag')::boolean, false) as integrity_flag,
         a.created_at::text as created_at
       from agent_suggestions a
       join submissions s on s.id = a.submission_id
       where a.status = 'pending'
       order by a.created_at desc limit 50`,
    )
    return NextResponse.json({ rows: result.rows })
  } catch (error) {
    logError('Agent suggestions load failed:')
    return NextResponse.json({ error: 'Could not load the approvals queue.' }, { status: 500 })
  }
}

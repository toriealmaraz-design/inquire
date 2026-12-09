import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

export async function GET() {
  const allowed = await guard('view_clients')
  if (!allowed.ok) return allowed.response

  try {
    const [chat, feedback, complaints, conversations] = await Promise.all([
      pool.query(`select count(*)::int as count from messages m join conversations c on c.id = m.conversation_id where m.sender_type = 'client' and coalesce(m.read, false) = false`),
      pool.query(`select count(*)::int as count from testimonials where status = 'pending'`),
      pool.query(`select count(*)::int as count from complaints where status = 'Open'`),
      pool.query(`
        select c.id, c.client_name, c.status, c.updated_at,
          count(m.id) filter (where m.sender_type = 'client' and coalesce(m.read, false) = false)::int as unread,
          max(m.created_at) as last_message_at,
          (array_agg(m.content order by m.created_at desc))[1] as last_message
        from conversations c left join messages m on m.conversation_id = c.id
        group by c.id, c.client_name, c.status, c.updated_at
        order by unread desc, max(m.created_at) desc nulls last limit 12
      `),
    ])
    return NextResponse.json({
      unread: {
        chat: Number(chat.rows[0]?.count ?? 0),
        feedback: Number(feedback.rows[0]?.count ?? 0),
        complaints: Number(complaints.rows[0]?.count ?? 0),
      },
      conversations: conversations.rows,
    })
  } catch (error) {
    logError('Inbox counts failed:')
    return NextResponse.json({ error: 'Could not load inbox counts.' }, { status: 500 })
  }
}

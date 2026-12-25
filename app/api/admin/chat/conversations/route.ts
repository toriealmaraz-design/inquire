import { NextResponse } from 'next/server'
import { desc, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { conversations, messages } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { can } from '@/lib/authz'
import { hasGranular, loadEffectivePermissions } from '@/lib/authz-db'
import { clientCodeFor } from '@/lib/agents/triage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Staff conversation list with anonymized client display names.
 * Only reveal-capable admins (reveal_contacts capability) see real client
 * names; specialists and agents see anonymized client codes only.
 */
export async function GET() {
  const allowed = await guard('update_assigned_ticket')
  if (!allowed.ok) return allowed.response
  const { user } = allowed
  const perms = await loadEffectivePermissions(user.id, user.role).catch(() => null)
  const canReveal = can(user.role, 'reveal_contacts') || (perms ? hasGranular(perms, 'clients.reveal') : false)

  const rows = await db.select({
    id: conversations.id,
    clientName: conversations.clientName,
    clientEmail: conversations.clientEmail,
    status: conversations.status,
    ticketId: conversations.ticketId,
    updatedAt: conversations.updatedAt,
    createdAt: conversations.createdAt,
  }).from(conversations)
    .where(eq(conversations.channel, 'client'))
    .orderBy(desc(conversations.updatedAt))
    .limit(100)

  const ids = rows.map((r) => r.id)
  const recent = ids.length
    ? await db.select({
        conversationId: messages.conversationId, content: messages.content,
        senderType: messages.senderType, read: messages.read, createdAt: messages.createdAt,
      }).from(messages).where(inArray(messages.conversationId, ids)).orderBy(desc(messages.id)).limit(2000)
    : []
  const lastByConvo = new Map<number, typeof recent[number]>()
  const unreadByConvo = new Map<number, number>()
  for (const m of recent) {
    if (m.conversationId == null) continue
    if (!lastByConvo.has(m.conversationId)) lastByConvo.set(m.conversationId, m)
    if (m.senderType === 'client' && !m.read) unreadByConvo.set(m.conversationId, (unreadByConvo.get(m.conversationId) || 0) + 1)
  }

  return NextResponse.json({
    conversations: rows.map((r) => ({
      id: r.id,
      displayName: canReveal ? r.clientName : `Client ${clientCodeFor(r.clientEmail || r.clientName, r.id)}`,
      status: r.status,
      ticketRef: canReveal ? r.ticketId : null,
      lastMessage: lastByConvo.get(r.id)?.content || '',
      unread: unreadByConvo.get(r.id) || 0,
      updatedAt: r.updatedAt,
      createdAt: r.createdAt,
    })),
  })
}

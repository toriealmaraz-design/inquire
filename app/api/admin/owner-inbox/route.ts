import { NextResponse } from 'next/server'
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { chatContactFlags, chatMessageSecrets, conversations, messages, users } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { detectContacts, maskContacts, maskedExcerpt } from '@/lib/chat-guard'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function serialize(m: typeof messages.$inferSelect) {
  return {
    id: m.id, conversationId: m.conversationId, senderType: m.senderType, senderId: m.senderId,
    content: m.content, read: m.read, createdAt: m.createdAt,
  }
}

async function ownerGate() {
  const allowed = await guard('manage_tickets')
  if (!allowed.ok) return allowed
  if (allowed.principal !== 'owner') {
    return { ok: false as const, response: NextResponse.json({ error: 'Only the Owner can access the Owner inbox.' }, { status: 403 }) }
  }
  return allowed
}

/**
 * Owner inbox: every staff-to-Owner thread with unread counts.
 * ?conversationId= returns one thread's messages (and marks it read).
 */
export async function GET(request: Request) {
  const allowed = await ownerGate()
  if (!allowed.ok) return allowed.response

  const conversationId = Number(new URL(request.url).searchParams.get('conversationId') || 0)
  if (Number.isInteger(conversationId) && conversationId > 0) {
    const [convo] = await db.select({ id: conversations.id }).from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.channel, 'owner'))).limit(1)
    if (!convo) return NextResponse.json({ error: 'Thread not found.' }, { status: 404 })
    await db.update(messages).set({ read: true })
      .where(and(eq(messages.conversationId, conversationId), sql`${messages.senderType} <> 'owner'`))
    const rows = await db.select().from(messages)
      .where(eq(messages.conversationId, conversationId)).orderBy(asc(messages.id))
    return NextResponse.json({ threadId: conversationId, messages: rows.map(serialize) })
  }

  const threads = await db.select({
    id: conversations.id, userId: conversations.ownerThreadUserId, userName: users.name,
    updatedAt: conversations.updatedAt,
  }).from(conversations)
    .leftJoin(users, eq(users.id, conversations.ownerThreadUserId))
    .where(eq(conversations.channel, 'owner'))
    .orderBy(desc(conversations.updatedAt))
    .limit(100)

  const ids = threads.map((t) => t.id)
  const unreadRows = ids.length
    ? await db.select({ conversationId: messages.conversationId, n: sql<number>`count(*)::int` })
        .from(messages)
        .where(and(inArray(messages.conversationId, ids), eq(messages.read, false), sql`${messages.senderType} <> 'owner'`))
        .groupBy(messages.conversationId)
    : []
  const unreadBy = new Map(unreadRows.map((r) => [r.conversationId, Number(r.n)]))
  const totalUnread = [...unreadBy.values()].reduce((a, b) => a + b, 0)
  return NextResponse.json({
    totalUnread,
    threads: threads.map((t) => ({ id: t.id, userId: t.userId, userName: t.userName || 'Staff', unread: unreadBy.get(t.id) || 0, updatedAt: t.updatedAt })),
  })
}

/** Owner reply into a staff thread (contact details masked + flagged, like all internal chat). */
export async function POST(request: Request) {
  const allowed = await ownerGate()
  if (!allowed.ok) return allowed.response
  const body = await request.json().catch(() => null)
  const conversationId = Number(body?.conversationId)
  const content = typeof body?.content === 'string' ? body.content.trim().slice(0, 4000) : ''
  if (!Number.isInteger(conversationId) || conversationId < 1 || !content) {
    return NextResponse.json({ error: 'Choose a thread and write a reply.' }, { status: 400 })
  }
  const [convo] = await db.select({ id: conversations.id }).from(conversations)
    .where(and(eq(conversations.id, conversationId), eq(conversations.channel, 'owner'))).limit(1)
  if (!convo) return NextResponse.json({ error: 'Thread not found.' }, { status: 404 })

  const hits = detectContacts(content)
  const masked = maskContacts(content, hits)
  const [row] = await db.insert(messages).values({
    conversationId, senderType: 'owner', senderId: allowed.user.id, content: masked, read: false,
    rawContentPresent: hits.length > 0,
  }).returning()
  if (hits.length) {
    await db.insert(chatMessageSecrets).values({ messageId: row.id, rawContent: content })
      .onConflictDoUpdate({ target: chatMessageSecrets.messageId, set: { rawContent: content } })
    await db.insert(chatContactFlags).values(hits.map((h) => ({
      messageId: row.id, conversationId, direction: 'internal', kind: h.kind,
      actorId: allowed.user.id, maskedExcerpt: maskedExcerpt(h), blocked: false,
    })))
  }
  await db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, conversationId))
  await audit({ actor: allowed.user, action: 'owner_inbox.reply', entity: 'conversation', entityId: conversationId, detail: {}, request })
  return NextResponse.json({ message: serialize(row) })
}

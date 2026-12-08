import { NextResponse } from 'next/server'
import { and, asc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { chatContactFlags, chatMessageSecrets, conversations, messages } from '@/lib/db/schema'
import { getStaffUser } from '@/lib/auth'
import { principalOf } from '@/lib/authz'
import { userHasOwnerContact } from '@/lib/owner-contact'
import { detectContacts, maskContacts, maskedExcerpt } from '@/lib/chat-guard'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function serialize(m: typeof messages.$inferSelect) {
  return {
    id: m.id, conversationId: m.conversationId, senderType: m.senderType, senderId: m.senderId,
    content: m.content, read: m.read, createdAt: m.createdAt,
  }
}

async function findOrCreateThread(userId: number, displayName: string) {
  const [existing] = await db.select({ id: conversations.id }).from(conversations)
    .where(and(eq(conversations.channel, 'owner'), eq(conversations.ownerThreadUserId, userId))).limit(1)
  if (existing) return existing.id
  const [row] = await db.insert(conversations).values({
    clientName: displayName,
    status: 'active',
    channel: 'owner',
    ownerThreadUserId: userId,
  }).onConflictDoNothing().returning({ id: conversations.id })
  if (row) return row.id
  const [again] = await db.select({ id: conversations.id }).from(conversations)
    .where(and(eq(conversations.channel, 'owner'), eq(conversations.ownerThreadUserId, userId))).limit(1)
  return again.id
}

/**
 * Staff-to-Owner thread for the signed-in user. Roles without the
 * owner.contact capability get { allowed:false } and must use the admin
 * queue (“Ask for help”) instead.
 */
export async function GET() {
  const user = await getStaffUser()
  if (!user) return NextResponse.json({ error: 'Staff sign-in required.' }, { status: 401 })
  const allowed = await userHasOwnerContact(user)
  if (!allowed) return NextResponse.json({ allowed: false })
  const principal = principalOf(user.role)
  if (principal === 'owner') {
    return NextResponse.json({ allowed: true, isOwner: true, thread: null, messages: [], unread: 0 })
  }
  const conversationId = await findOrCreateThread(user.id, user.name)
  await db.update(messages).set({ read: true })
    .where(and(eq(messages.conversationId, conversationId), eq(messages.senderType, 'owner')))
  const rows = await db.select().from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(asc(messages.id))
  return NextResponse.json({
    allowed: true,
    isOwner: false,
    thread: { id: conversationId },
    messages: rows.map(serialize),
    unread: 0,
  })
}

/** Send a message to the Owner (capability-gated; contact details are masked + flagged internally). */
export async function POST(request: Request) {
  const user = await getStaffUser()
  if (!user) return NextResponse.json({ error: 'Staff sign-in required.' }, { status: 401 })
  const allowed = await userHasOwnerContact(user)
  if (!allowed) {
    return NextResponse.json({ allowed: false, error: 'You don’t have direct Owner messaging. Use “Ask for help” — it goes to the admin queue.' }, { status: 403 })
  }
  const body = await request.json().catch(() => null)
  const content = typeof body?.content === 'string' ? body.content.trim().slice(0, 4000) : ''
  if (!content) return NextResponse.json({ error: 'Write a message first.' }, { status: 400 })

  const conversationId = await findOrCreateThread(user.id, user.name)
  const hits = detectContacts(content)
  const masked = maskContacts(content, hits)
  const principal = principalOf(user.role)
  const senderType = principal === 'owner' ? 'owner' : principal === 'specialist' ? 'specialist' : 'support'
  const [row] = await db.insert(messages).values({
    conversationId, senderType, senderId: user.id, content: masked, read: false,
    rawContentPresent: hits.length > 0,
  }).returning()
  if (hits.length) {
    await db.insert(chatMessageSecrets).values({ messageId: row.id, rawContent: content })
      .onConflictDoUpdate({ target: chatMessageSecrets.messageId, set: { rawContent: content } })
    await db.insert(chatContactFlags).values(hits.map((h) => ({
      messageId: row.id, conversationId, direction: 'internal', kind: h.kind,
      actorId: user.id, maskedExcerpt: maskedExcerpt(h), blocked: false,
    })))
  }
  await db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, conversationId))
  return NextResponse.json({ message: serialize(row) })
}

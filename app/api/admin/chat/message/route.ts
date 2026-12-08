import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { chatContactFlags, conversations, messages } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { detectContacts, maskedExcerpt } from '@/lib/chat-guard'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function serialize(m: typeof messages.$inferSelect) {
  return {
    id: m.id, conversationId: m.conversationId, senderType: m.senderType, senderId: m.senderId,
    content: m.content, read: m.read, replyTo: m.replyTo, editedAt: m.editedAt,
    hasHiddenContact: m.rawContentPresent, createdAt: m.createdAt,
  }
}

const BLOCKED_ERROR = 'This message contains contact details, so it was blocked. Keep all communication inside Live Chat — never share phone numbers, emails or external contact links.'

async function flagBlocked(conversationId: number, actorId: number, content: string) {
  const hits = detectContacts(content)
  if (!hits.length) return hits
  await db.insert(chatContactFlags).values(hits.map((h) => ({
    messageId: null,
    conversationId,
    direction: 'staff_to_client',
    kind: h.kind,
    actorId,
    maskedExcerpt: maskedExcerpt(h),
    blocked: true,
  })))
  return hits
}

/** Staff send into a client conversation (or forward into another). Contact details are blocked + flagged. */
export async function POST(request: Request) {
  const allowed = await guard('update_assigned_ticket')
  if (!allowed.ok) return allowed.response
  const { user, principal } = allowed
  const body = await request.json().catch(() => null)
  const conversationId = Number(body?.conversationId)
  const content = typeof body?.content === 'string' ? body.content.trim().slice(0, 4000) : ''
  if (!Number.isInteger(conversationId) || conversationId < 1 || !content) {
    return NextResponse.json({ error: 'Choose a conversation and write a message.' }, { status: 400 })
  }
  const replyToId = Number.isInteger(Number(body?.replyToId)) && Number(body.replyToId) > 0 ? Number(body.replyToId) : null

  const [convo] = await db.select({ id: conversations.id, channel: conversations.channel })
    .from(conversations).where(eq(conversations.id, conversationId)).limit(1)
  if (!convo) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 })
  if (convo.channel !== 'client') {
    return NextResponse.json({ error: 'Use the Owner inbox for Owner threads.', code: 'owner_channel' }, { status: 409 })
  }

  const hits = await flagBlocked(conversationId, user.id, content)
  if (hits.length) {
    await audit({ actor: user, action: 'chat.contact_blocked', entity: 'conversation', entityId: conversationId, detail: { kinds: hits.map((h) => h.kind) }, request })
    return NextResponse.json({ error: BLOCKED_ERROR, code: 'contact_blocked', kinds: hits.map((h) => h.kind) }, { status: 400 })
  }

  const senderType = principal === 'owner' ? 'owner' : principal === 'specialist' ? 'specialist' : 'support'
  const [row] = await db.insert(messages).values({
    conversationId, senderType, senderId: user.id, content, read: false, replyTo: replyToId,
  }).returning()
  await db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, conversationId))
  return NextResponse.json({ message: serialize(row) })
}

/** Staff edits own message: same contact block applies. */
export async function PATCH(request: Request) {
  const allowed = await guard('update_assigned_ticket')
  if (!allowed.ok) return allowed.response
  const { user } = allowed
  const body = await request.json().catch(() => null)
  const messageId = Number(body?.messageId)
  const content = typeof body?.content === 'string' ? body.content.trim().slice(0, 4000) : ''
  if (!Number.isInteger(messageId) || messageId < 1 || !content) {
    return NextResponse.json({ error: 'Choose a message to edit.' }, { status: 400 })
  }
  const [msg] = await db.select().from(messages).where(eq(messages.id, messageId)).limit(1)
  if (!msg) return NextResponse.json({ error: 'Message not found.' }, { status: 404 })
  if (msg.senderId !== user.id) return NextResponse.json({ error: 'You can only edit your own messages.' }, { status: 403 })

  const hits = await flagBlocked(msg.conversationId!, user.id, content)
  if (hits.length) {
    await audit({ actor: user, action: 'chat.contact_blocked', entity: 'conversation', entityId: msg.conversationId, detail: { kinds: hits.map((h) => h.kind), edit: true }, request })
    return NextResponse.json({ error: BLOCKED_ERROR, code: 'contact_blocked', kinds: hits.map((h) => h.kind) }, { status: 400 })
  }
  const now = new Date()
  const [updated] = await db.update(messages)
    .set({ content, editedAt: now })
    .where(eq(messages.id, messageId)).returning()
  return NextResponse.json({ message: serialize(updated) })
}

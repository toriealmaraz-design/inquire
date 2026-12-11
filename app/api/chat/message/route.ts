import { NextResponse } from 'next/server'
import { and, count, eq, gte, lte, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { chatContactFlags, chatMessageSecrets, conversations, messages, settings, submissions } from '@/lib/db/schema'
import { normTicket, TICKET_RE } from '@/lib/fields'
import { contactKey, detectPhone, maskPhone, containsContact } from '@/lib/phone'
import { consumeRateLimit } from '@/lib/rate-limit'
import { createChatSession, getChatSessionFromRequest, sessionCookieOptions, CHAT_SESSION_COOKIE } from '@/lib/chat-session'
import { detectContacts, maskContacts, maskedExcerpt } from '@/lib/chat-guard'
import { clientCodeFor } from '@/lib/agents/triage'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function serialize(m: typeof messages.$inferSelect) {
  return {
    id: m.id, conversationId: m.conversationId, senderType: m.senderType, senderId: m.senderId,
    content: m.content, read: m.read, replyTo: m.replyTo, editedAt: m.editedAt,
    hasHiddenContact: m.rawContentPresent, createdAt: m.createdAt,
  }
}

async function insertFlags(input: {
  messageId: number | null
  conversationId: number
  direction: string
  actorId: number | null
  content: string
}) {
  const hits = detectContacts(input.content)
  if (!hits.length) return hits
  await db.insert(chatContactFlags).values(hits.map((h) => ({
    messageId: input.messageId,
    conversationId: input.conversationId,
    direction: input.direction,
    kind: h.kind,
    actorId: input.actorId,
    maskedExcerpt: maskedExcerpt(h),
    blocked: false,
  })))
  return hits
}

async function awayInfo(conversationId: number, createdAt: Date) {
  const since = new Date(Date.now() - 15 * 60_000)
  const [staffMsg] = await db.select({ id: messages.id }).from(messages)
    .where(and(
      eq(messages.conversationId, conversationId),
      inStaffTypes(),
      gte(messages.createdAt, since),
    )).limit(1)
  const [cfg] = await db.select({ away: settings.chatAwayMessage }).from(settings).where(eq(settings.id, 1)).limit(1).catch(() => [])
  const [queueRows] = await db.select({ n: count() }).from(conversations)
    .where(and(eq(conversations.channel, 'client'), eq(conversations.status, 'active'), lte(conversations.createdAt, createdAt)))
  return {
    away: !staffMsg,
    awayMessage: cfg?.away || 'Our team is away right now — leave a message and we’ll reply here.',
    queuePosition: Number(queueRows?.n ?? 1),
  }
}

function inStaffTypes() {
  return sql`${messages.senderType} in ('support','specialist','owner','agent')`
}

async function handlePost(request: Request) {
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
  const rate = await consumeRateLimit(`chat-client:${ip}`, 40, 3600)
  if (!rate.allowed) return NextResponse.json({ error: 'Too many messages — please wait a little and try again.' }, { status: 429 })

  const body = await request.json().catch(() => null)
  const content = typeof body?.content === 'string' ? body.content.trim().slice(0, 4000) : ''
  if (!content) return NextResponse.json({ error: 'Write a message first.' }, { status: 400 })
  const replyToId = Number.isInteger(Number(body?.replyToId)) && Number(body.replyToId) > 0 ? Number(body.replyToId) : null

  let conversationId: number
  let ticketRef: string | null = null
  let sessionToken: string | null = null

  const requestedConvo = Number(body?.conversationId)
  if (Number.isInteger(requestedConvo) && requestedConvo > 0) {
    const session = await getChatSessionFromRequest(request)
    if (!session || session.conversationId !== requestedConvo) {
      return NextResponse.json({ error: 'This chat session has expired. Reopen the chat to continue.' }, { status: 403 })
    }
    const [convo] = await db.select({ id: conversations.id, channel: conversations.channel, status: conversations.status })
      .from(conversations).where(eq(conversations.id, requestedConvo)).limit(1)
    if (!convo || convo.channel !== 'client') return NextResponse.json({ error: 'Chat not found.' }, { status: 404 })
    conversationId = convo.id
    ticketRef = session.ticketRef
  } else {
    const ticketMatch = typeof body?.ticketId === 'string' ? body.ticketId.match(TICKET_RE) : null
    let clientName = 'Website visitor'
    if (ticketMatch) {
      ticketRef = ticketMatch[0].toUpperCase()
      const contact = contactKey(typeof body?.contact === 'string' ? body.contact : '')
      if (!contact) {
        return NextResponse.json({ error: 'Enter the phone number or email used for this ticket to continue its chat.', code: 'ticket_contact_required' }, { status: 400 })
      }
      const [ticket] = await db.select({ id: submissions.id, clientContact: submissions.clientContact })
        .from(submissions)
        .where(sql`replace(upper(${submissions.ticketId}), '-', '') = ${normTicket(ticketMatch[0].toUpperCase())}`)
        .limit(1)
      if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
      if (contactKey(ticket.clientContact) !== contact) {
        return NextResponse.json({ error: 'That contact does not match this ticket.' }, { status: 403 })
      }
      clientName = `Client ${clientCodeFor(typeof body.contact === 'string' ? body.contact : '', ticket.id)}`
    }
    const [convo] = await db.insert(conversations).values({
      clientName, status: 'active', channel: 'client', ticketId: ticketRef,
    }).returning({ id: conversations.id, createdAt: conversations.createdAt })
    conversationId = convo.id
    sessionToken = await createChatSession(conversationId, ticketRef)
  }

  const hits = detectContacts(content)
  const masked = maskContacts(content, hits)
  const [row] = await db.insert(messages).values({
    conversationId,
    senderType: 'client',
    content: masked,
    read: false,
    replyTo: replyToId,
    rawContentPresent: hits.length > 0,
  }).returning()
  if (hits.length) {
    await db.insert(chatMessageSecrets).values({ messageId: row.id, rawContent: content })
      .onConflictDoUpdate({ target: chatMessageSecrets.messageId, set: { rawContent: content } })
    await insertFlags({ messageId: row.id, conversationId, direction: 'client_to_staff', actorId: null, content })
  }
  await db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, conversationId))
  const [convo] = await db.select({ createdAt: conversations.createdAt }).from(conversations).where(eq(conversations.id, conversationId)).limit(1)
  const info = await awayInfo(conversationId, convo?.createdAt || new Date())

  const response = NextResponse.json({ message: serialize(row), conversationId, ticketRef, ...info })
  if (sessionToken) response.cookies.set(CHAT_SESSION_COOKIE, sessionToken, sessionCookieOptions())
  return response
}

export async function POST(request: Request) {
  try {
    return await handlePost(request)
  } catch (error) {
    logError('Client chat message failed:')
    return NextResponse.json({ error: 'Could not send that message. Please try again.' }, { status: 500 })
  }
}

/** Client edits own message: re-runs the contact guard; stored masked. */
export async function PATCH(request: Request) {
  try {
    const session = await getChatSessionFromRequest(request)
    if (!session) return NextResponse.json({ error: 'This chat session has expired. Reopen the chat to continue.' }, { status: 403 })
    const body = await request.json().catch(() => null)
    const messageId = Number(body?.messageId)
    const content = typeof body?.content === 'string' ? body.content.trim().slice(0, 4000) : ''
    if (!Number.isInteger(messageId) || messageId < 1 || !content) {
      return NextResponse.json({ error: 'Choose a message to edit.' }, { status: 400 })
    }
    const [msg] = await db.select().from(messages).where(eq(messages.id, messageId)).limit(1)
    if (!msg || msg.conversationId !== session.conversationId || msg.senderType !== 'client') {
      return NextResponse.json({ error: 'Message not found.' }, { status: 404 })
    }
    const hits = detectContacts(content)
    const masked = maskContacts(content, hits)
    const now = new Date()
    const [updated] = await db.update(messages)
      .set({ content: masked, editedAt: now, rawContentPresent: hits.length > 0, updatedAt: now } as never)
      .where(eq(messages.id, messageId)).returning()
    if (hits.length) {
      await db.insert(chatMessageSecrets).values({ messageId, rawContent: content })
        .onConflictDoUpdate({ target: chatMessageSecrets.messageId, set: { rawContent: content } })
      await insertFlags({ messageId, conversationId: session.conversationId, direction: 'client_to_staff', actorId: null, content })
    }
    return NextResponse.json({ message: serialize(updated) })
  } catch (error) {
    logError('Client chat edit failed:')
    return NextResponse.json({ error: 'Could not edit that message.' }, { status: 500 })
  }
}

import { NextResponse } from 'next/server'
import { and, count, desc, eq, lte, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { chatSessions, conversations, messages, settings, submissions } from '@/lib/db/schema'
import { normTicket, TICKET_RE } from '@/lib/fields'
import { contactKey, detectPhone, maskPhone, containsContact } from '@/lib/phone'
import { consumeRateLimit } from '@/lib/rate-limit'
import { createChatSession, getChatSessionFromRequest, sessionCookieOptions, CHAT_SESSION_COOKIE } from '@/lib/chat-session'
import { clientCodeFor } from '@/lib/agents/triage'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function awayAndQueue(conversationId: number) {
  const since = new Date(Date.now() - 15 * 60_000)
  const [staffMsg] = await db.select({ id: messages.id }).from(messages)
    .where(and(eq(messages.conversationId, conversationId), sql`${messages.senderType} in ('support','specialist','owner','agent')`, sql`${messages.createdAt} >= ${since}`))
    .limit(1)
  const [cfg] = await db.select({ away: settings.chatAwayMessage }).from(settings).where(eq(settings.id, 1)).limit(1).catch(() => [])
  const [convo] = await db.select({ createdAt: conversations.createdAt }).from(conversations).where(eq(conversations.id, conversationId)).limit(1)
  const createdAt = convo?.createdAt || new Date()
  const [queueRows] = await db.select({ n: count() }).from(conversations)
    .where(and(eq(conversations.channel, 'client'), eq(conversations.status, 'active'), lte(conversations.createdAt, createdAt)))
  return {
    away: !staffMsg,
    awayMessage: cfg?.away || 'Our team is away right now — leave a message and we’ll reply here.',
    queuePosition: Number(queueRows?.n ?? 1),
  }
}

/** Current browser chat session (from the httpOnly cookie), with away/queue info. */
export async function GET(request: Request) {
  try {
    const session = await getChatSessionFromRequest(request)
    if (!session) return NextResponse.json({ conversationId: null })
    const info = await awayAndQueue(session.conversationId).catch(() => ({ away: true, awayMessage: '', queuePosition: 1 }))
    return NextResponse.json({ conversationId: session.conversationId, ticketRef: session.ticketRef, ...info })
  } catch {
    return NextResponse.json({ conversationId: null })
  }
}

/** Exchange ticket number + brief contact (“delivery code”) for a chat session bound to that ticket. */
export async function POST(request: Request) {
  try {
    const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
    const body = await request.json().catch(() => null)
    const startLimit = await consumeRateLimit(`chat-start:${ip}`, 20, 3600)
    if (!startLimit.allowed) {
      return NextResponse.json({ error: 'We’re very busy right now. Please wait a minute and try again.' }, { status: 429 })
    }
    if (body?.action === 'start') {
      const startMatch = typeof body?.ticketId === 'string' ? body.ticketId.match(TICKET_RE) : null
      let boundTicketRef: string | null = null
      let startClientName = 'Website visitor'
      if (startMatch && typeof body?.contact === 'string' && body.contact.trim()) {
        boundTicketRef = startMatch[0].toUpperCase()
        const [t] = await db.select({ id: submissions.id, clientContact: submissions.clientContact })
          .from(submissions)
          .where(sql`replace(upper(${submissions.ticketId}), '-', '') = ${normTicket(startMatch[0].toUpperCase())}`)
          .limit(1)
        if (!t || contactKey(t.clientContact) !== contactKey(body.contact)) {
          return NextResponse.json({ error: 'That contact does not match this ticket.' }, { status: 403 })
        }
        startClientName = `Client ${clientCodeFor(body.contact, t.id)}`
      }
      const [convo] = await db.insert(conversations).values({
        clientName: startClientName, status: 'active', channel: 'client', ticketId: boundTicketRef,
      }).returning({ id: conversations.id })
      const token = await createChatSession(convo.id, boundTicketRef)
      const info = await awayAndQueue(convo.id).catch(() => ({ away: true, awayMessage: '', queuePosition: 1 }))
      const response = NextResponse.json({ conversationId: convo.id, ticketRef: boundTicketRef, ...info })
      response.cookies.set(CHAT_SESSION_COOKIE, token, sessionCookieOptions())
      return response
    }
    const match = (typeof body?.ticketId === 'string' ? body.ticketId : '').match(TICKET_RE)
    if (!match) return NextResponse.json({ error: 'Ticket numbers look like AC-2610-001.' }, { status: 400 })
    const ticketRef = match[0].toUpperCase()
    const rate = await consumeRateLimit(`chat-session:${ticketRef}:${ip}`, 10, 3600)
    if (!rate.allowed) return NextResponse.json({ error: 'Too many attempts. Please wait a little and try again.' }, { status: 429 })
    const contact = contactKey(typeof body?.contact === 'string' ? body.contact : '')
    if (!contact) return NextResponse.json({ error: 'Enter the phone number or email used for this ticket.' }, { status: 400 })

    const [ticket] = await db.select({ id: submissions.id, clientContact: submissions.clientContact })
      .from(submissions)
      .where(sql`replace(upper(${submissions.ticketId}), '-', '') = ${normTicket(ticketRef)}`)
      .limit(1)
    if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
    if (contactKey(ticket.clientContact) !== contact) {
      return NextResponse.json({ error: 'That contact does not match this ticket.' }, { status: 403 })
    }

    let conversationId: number
    const [existing] = await db.select({ id: conversations.id }).from(conversations)
      .where(and(eq(conversations.ticketId, ticketRef), eq(conversations.channel, 'client'), eq(conversations.status, 'active')))
      .orderBy(desc(conversations.createdAt))
      .limit(1)
    if (existing) {
      conversationId = existing.id
    } else {
      const [convo] = await db.insert(conversations).values({
        clientName: `Client ${clientCodeFor(typeof body.contact === 'string' ? body.contact : '', ticket.id)}`,
        status: 'active', channel: 'client', ticketId: ticketRef,
      }).returning({ id: conversations.id })
      conversationId = convo.id
    }
    const token = await createChatSession(conversationId, ticketRef)
    const info = await awayAndQueue(conversationId).catch(() => ({ away: true, awayMessage: '', queuePosition: 1 }))
    const response = NextResponse.json({ conversationId, ticketRef, ...info })
    response.cookies.set(CHAT_SESSION_COOKIE, token, sessionCookieOptions())
    return response
  } catch (error) {
    logError('Chat session exchange failed:')
    return NextResponse.json({ error: 'Could not open that chat. Please try again.' }, { status: 500 })
  }
}

/** Clear the browser chat session (start a fresh conversation next time). */
export async function DELETE(request: Request) {
  const session = await getChatSessionFromRequest(request).catch(() => null)
  if (session) {
    await db.delete(chatSessions).where(eq(chatSessions.token, session.token)).catch(() => null)
  }
  const response = NextResponse.json({ ok: true })
  response.cookies.set(CHAT_SESSION_COOKIE, '', { ...sessionCookieOptions(), maxAge: 0 })
  return response
}

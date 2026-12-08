import { randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { chatSessions } from '@/lib/db/schema'

/** Browser chat session tokens bound to a conversation (and optionally a ticket). */
export const CHAT_SESSION_COOKIE = 'chat_session'
const TTL_MS = 30 * 86_400_000

export async function createChatSession(conversationId: number, ticketRef?: string | null): Promise<string> {
  const token = randomBytes(24).toString('hex')
  await db.insert(chatSessions).values({
    token,
    conversationId,
    ticketRef: ticketRef || null,
    expiresAt: new Date(Date.now() + TTL_MS),
  })
  return token
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: Math.round(TTL_MS / 1000),
  }
}

export async function getChatSessionFromRequest(request: Request): Promise<{ token: string; conversationId: number; ticketRef: string | null } | null> {
  try {
    const header = request.headers.get('cookie') || ''
    const match = header.match(new RegExp(`(?:^|;\\s*)${CHAT_SESSION_COOKIE}=([^;]+)`))
    const token = match?.[1] ? decodeURIComponent(match[1]) : ''
    if (!token) return null
    const [row] = await db.select().from(chatSessions).where(eq(chatSessions.token, token)).limit(1)
    if (!row) return null
    if (new Date(row.expiresAt).getTime() < Date.now()) {
      await db.delete(chatSessions).where(eq(chatSessions.token, token)).catch(() => null)
      return null
    }
    return { token, conversationId: row.conversationId, ticketRef: row.ticketRef }
  } catch {
    return null
  }
}

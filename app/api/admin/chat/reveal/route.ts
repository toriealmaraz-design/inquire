import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { chatMessageSecrets, messages } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Reveal the original (unmasked) text of a flagged client message.
 * Reveal-contact capability only; every reveal is audit-logged.
 */
export async function GET(request: Request) {
  const allowed = await guard('reveal_contacts')
  if (!allowed.ok) return allowed.response
  const messageId = Number(new URL(request.url).searchParams.get('messageId') || 0)
  if (!Number.isInteger(messageId) || messageId < 1) return NextResponse.json({ error: 'Choose a message.' }, { status: 400 })
  const [secret] = await db.select().from(chatMessageSecrets).where(eq(chatMessageSecrets.messageId, messageId)).limit(1)
  if (!secret) return NextResponse.json({ error: 'No hidden contact details on that message.' }, { status: 404 })
  const [msg] = await db.select({ conversationId: messages.conversationId }).from(messages).where(eq(messages.id, messageId)).limit(1)
  await audit({
    actor: allowed.user, action: 'chat.reveal', entity: 'message', entityId: messageId,
    detail: { conversationId: msg?.conversationId ?? null }, request,
  })
  return NextResponse.json({ rawContent: secret.rawContent })
}

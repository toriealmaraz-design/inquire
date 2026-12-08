import { NextResponse } from 'next/server'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { chatContactFlags, users } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Contact-guard flags for admin review (includes per-person repeat counts). */
export async function GET(request: Request) {
  const allowed = await guard('manage_tickets')
  if (!allowed.ok) return allowed.response
  const conversationId = Number(new URL(request.url).searchParams.get('conversationId') || 0)
  const rows = await db.select({
    id: chatContactFlags.id, messageId: chatContactFlags.messageId, conversationId: chatContactFlags.conversationId,
    direction: chatContactFlags.direction, kind: chatContactFlags.kind, actorId: chatContactFlags.actorId,
    actorName: users.name, maskedExcerpt: chatContactFlags.maskedExcerpt, blocked: chatContactFlags.blocked,
    reviewedAt: chatContactFlags.reviewedAt, createdAt: chatContactFlags.createdAt,
  }).from(chatContactFlags)
    .leftJoin(users, eq(users.id, chatContactFlags.actorId))
    .orderBy(desc(chatContactFlags.id))
    .limit(conversationId > 0 ? 200 : 100)

  const filtered = conversationId > 0 ? rows.filter((r) => r.conversationId === conversationId) : rows
  const repeatCounts = new Map<number, number>()
  if (conversationId > 0) {
    for (const r of rows) if (r.actorId) repeatCounts.set(r.actorId, (repeatCounts.get(r.actorId) || 0) + 1)
  }
  return NextResponse.json({
    flags: filtered,
    repeatCounts: Object.fromEntries(repeatCounts),
    flaggedMessageIds: [...new Set(filtered.map((f) => f.messageId).filter((x): x is number => x != null))],
  })
}

/** Mark a flag reviewed. */
export async function PATCH(request: Request) {
  const allowed = await guard('manage_tickets')
  if (!allowed.ok) return allowed.response
  const body = await request.json().catch(() => null)
  const flagId = Number(body?.flagId)
  if (!Number.isInteger(flagId) || flagId < 1) return NextResponse.json({ error: 'Choose a flag.' }, { status: 400 })
  await db.update(chatContactFlags)
    .set({ reviewedAt: new Date(), reviewedBy: allowed.user.id })
    .where(eq(chatContactFlags.id, flagId))
  await audit({ actor: allowed.user, action: 'chat.flag_review', entity: 'chat_contact_flag', entityId: flagId, detail: {}, request })
  return NextResponse.json({ ok: true })
}

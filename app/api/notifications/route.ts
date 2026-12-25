import { NextResponse } from 'next/server'
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { notifications, submissions } from '@/lib/db/schema'
import { pool } from '@/lib/db'
import { principalOf } from '@/lib/authz'
import { getStaffUser } from '@/lib/auth'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Your latest notifications + unread count
export async function GET() {
  const user = await getStaffUser()
  if (!user) return NextResponse.json({ error: 'Staff sign-in required.' }, { status: 403 })
  const [items, [{ unread }]] = await Promise.all([
    db.select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(40),
    db.select({ unread: sql<number>`count(*)::int` }).from(notifications).where(and(eq(notifications.userId, user.id), eq(notifications.read, false))),
  ])
  // Live operational counts for the notifications center chips.
  const principal = principalOf(user.role)
  const specialistScope = principal === 'specialist' ? `and assigned_to = ${Number(user.id)}` : ''
  let summary: { briefs: number; overdue: number; dueSoon: number; feedback: number | null; chat: number } = {
    briefs: 0, overdue: 0, dueSoon: 0, feedback: null, chat: 0,
  }
  try {
    const [counts] = await Promise.all([
      pool.query<{ briefs: number; overdue: number; due_soon: number; feedback: number; chat: number }>(
        `select
           (select count(*)::int from submissions where created_at >= now() - interval '24 hours' ${specialistScope}) as briefs,
           (select count(*)::int from submissions where paid_at is null and coalesce(status, '') !~* 'delivered|complete|paid|cancel' and due_at is not null and due_at < now() ${specialistScope}) as overdue,
           (select count(*)::int from submissions where paid_at is null and coalesce(status, '') !~* 'delivered|complete|paid|cancel' and due_at is not null and due_at >= now() and due_at <= now() + interval '48 hours' ${specialistScope}) as due_soon,
           (select count(*)::int from testimonials where status = 'pending') as feedback,
           (select count(*)::int from messages where sender_type = 'client' and read = false) as chat`,
      ),
    ])
    const c = counts.rows[0] || ({} as Record<string, number>)
    summary = {
      briefs: Number(c.briefs || 0),
      overdue: Number(c.overdue || 0),
      dueSoon: Number(c.due_soon || 0),
      feedback: principal === 'specialist' ? null : Number(c.feedback || 0),
      chat: Number(c.chat || 0),
    }
  } catch (error) {
    logError('Notification summary failed:')
  }
  return NextResponse.json({ unread, items, summary }, { headers: { 'Cache-Control': 'no-store' } })
}

// { ids: number[] } marks some read; { all: true } marks everything read;
// { conversationId: number } marks all notifications for that conversation read;
export async function POST(request: Request) {
  const user = await getStaffUser()
  if (!user) return NextResponse.json({ error: 'Staff sign-in required.' }, { status: 403 })
  const body = await request.json().catch(() => ({}))
  const mine = eq(notifications.userId, user.id)
  if (body?.clear === true) {
    await db.delete(notifications).where(and(mine, eq(notifications.read, true)))
  } else if (body?.all === true) {
    await db.update(notifications).set({ read: true }).where(and(mine, eq(notifications.read, false)))
  } else if (body?.conversationId !== undefined) {
    // Mark all notifications for this conversation as read in one transaction.
    // Also update the conversation's last-read marker if needed.
    await db.update(notifications).set({ read: true, readAt: new Date() }).where(and(mine, eq(notifications.conversationId, body.conversationId)))
  } else if (Array.isArray(body?.ids) && body.ids.length) {
    const ids = body.ids.map(Number).filter(Number.isInteger).slice(0, 100)
    await db.update(notifications).set({ read: true }).where(and(mine, inArray(notifications.id, ids)))
  }
  return NextResponse.json({ ok: true })
}

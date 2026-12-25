import { db } from '@/lib/db'
import { eq } from 'drizzle-orm'
import { notifications, users } from '@/lib/db/schema'
import { logError } from '@/lib/log'

/**
 * Best-effort in-app notification rows (the bell in the dashboard/agent
 * headers). Never throws into the caller — a missed notification must not
 * fail the underlying action.
 */
export async function notifyUsers(
  userIds: number[],
  note: { title: string; body?: string | null; url?: string | null; tag: string; conversationId?: number; entityType?: string; readAt?: Date },
): Promise<void> {
  const ids = [...new Set(userIds.filter((id) => Number.isInteger(id) && id > 0))].slice(0, 200)
  if (!ids.length) return
  try {
    await db.insert(notifications).values(ids.map((userId) => ({
      userId,
      conversationId: note.conversationId,
      entityType: note.entityType || 'chat',
      readAt: note.readAt,
      title: note.title.slice(0, 160),
      body: (note.body || '').slice(0, 500) || null,
      url: (note.url || '').slice(0, 300) || null,
      tag: note.tag.slice(0, 80),
    })))
  } catch (error) {
    logError('Notification rows failed:')
  }
}


export type NotificationPrefKey = 'briefFromLink' | 'ticketAssigned' | 'payoutSent'

/**
 * Notify one user unless they turned that notification type off in their
 * portal preferences (users.profile.notificationPrefs). Default is on.
 */
export async function notifyIfPref(
  userId: number,
  pref: NotificationPrefKey,
  note: { title: string; body?: string | null; url?: string | null; tag: string },
): Promise<void> {
  try {
    const [row] = await db.select({ profile: users.profile }).from(users).where(eq(users.id, userId)).limit(1)
    const prefs = (row?.profile && typeof row.profile === 'object'
      ? ((row.profile as Record<string, unknown>).notificationPrefs as Record<string, unknown> | undefined)
      : undefined) || {}
    if (prefs[pref] === false) return
    await notifyUsers([userId], note)
  } catch (error) {
    logError('Notification pref check failed:')
  }
}

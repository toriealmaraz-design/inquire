import { db } from '@/lib/db'
import { notifications } from '@/lib/db/schema'

/**
 * Best-effort in-app notification rows (the bell in the dashboard/agent
 * headers). Never throws into the caller — a missed notification must not
 * fail the underlying action.
 */
export async function notifyUsers(
  userIds: number[],
  note: { title: string; body?: string | null; url?: string | null; tag: string },
): Promise<void> {
  const ids = [...new Set(userIds.filter((id) => Number.isInteger(id) && id > 0))].slice(0, 200)
  if (!ids.length) return
  try {
    await db.insert(notifications).values(ids.map((userId) => ({
      userId,
      title: note.title.slice(0, 160),
      body: (note.body || '').slice(0, 500) || null,
      url: (note.url || '').slice(0, 300) || null,
      tag: note.tag.slice(0, 80),
    })))
  } catch (error) {
    console.error('Notification rows failed:', error)
  }
}

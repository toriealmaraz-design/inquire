import webpush from 'web-push'
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { notifications, pushSubscriptions, users } from '@/lib/db/schema'
import { logError } from '@/lib/log'

export type PushPayload = { title: string; body: string; url?: string; tag?: string; conversationId?: number; entityType?: string; readAt?: Date }

type Target = { userIds?: number[]; field?: string | null }

let configured = false

/** VAPID keys come only from env; nothing is read from the database. */
function vapidKeys() {
  return {
    publicKey: (process.env.VAPID_PUBLIC_KEY || '').trim(),
    privateKey: (process.env.VAPID_PRIVATE_KEY || '').trim(),
  }
}

async function configure() {
  if (configured) return true
  const { publicKey, privateKey } = vapidKeys()
  if (!publicKey || !privateKey) return false
  const contact = process.env.SUPER_ADMIN_EMAIL ? `mailto:${process.env.SUPER_ADMIN_EMAIL}` : 'mailto:admin@example.com'
  webpush.setVapidDetails(contact, publicKey, privateKey)
  configured = true
  return true
}

export async function getVapidPublicKey() {
  return vapidKeys().publicKey || null
}

/**
 * Notify active staff: saves an in-app notification AND pushes to their devices.
 * - userIds: only those users
 * - field: only staff assigned to that field
 * - neither: every active staff member
 * Dead subscriptions (404/410) are removed. Returns devices reached.
 */
export async function sendPush(target: Target, payload: PushPayload) {
  const conditions = [eq(users.status, 'active')]
  if (target.userIds?.length) conditions.push(inArray(users.id, target.userIds))
  else if (target.field) conditions.push(eq(users.field, target.field))
  if (target.userIds && !target.userIds.length) return 0

  // 1) Save to every recipient's in-app notification bell (works even without push enabled).
  //    A newer alert with the same tag (e.g. chat reminders) replaces the older unread one.
  try {
    const recipients = (await db.select({ id: users.id }).from(users).where(and(...conditions))).map((u) => u.id)
    if (recipients.length && payload.tag !== 'test') {
      if (payload.tag) {
        await db.delete(notifications).where(and(inArray(notifications.userId, recipients), eq(notifications.tag, payload.tag), eq(notifications.read, false)))
      }
      await db.insert(notifications).values(
        recipients.map((userId) => ({ userId, conversationId: payload.conversationId, entityType: payload.entityType || 'chat', readAt: payload.readAt, title: payload.title.slice(0, 160), body: payload.body?.slice(0, 500), url: payload.url || null, tag: payload.tag || null }))
      )
    }
  } catch (error) {
    logError('Saving notifications failed:')
  }

  // 2) Push to their devices
  if (!(await configure())) return 0

  const subs = await db
    .select({ id: pushSubscriptions.id, endpoint: pushSubscriptions.endpoint, p256dh: pushSubscriptions.p256dh, auth: pushSubscriptions.auth })
    .from(pushSubscriptions)
    .innerJoin(users, eq(pushSubscriptions.userId, users.id))
    .where(and(...conditions))

  const body = JSON.stringify(payload)
  const deliver = (s: (typeof subs)[number]) =>
    webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 60 * 60 * 24, timeout: 10_000 })
  const results = await Promise.allSettled(
    subs.map(async (s) => {
      try {
        return await deliver(s)
      } catch (error) {
        // Network blips have no status code: retry once
        if ((error as { statusCode?: number })?.statusCode) throw error
        await new Promise((r) => setTimeout(r, 800))
        return deliver(s)
      }
    })
  )

  const dead: number[] = []
  let sent = 0
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') sent++
    else {
      const err = r.reason as { statusCode?: number; body?: string; message?: string }
      if (err?.statusCode === 404 || err?.statusCode === 410) dead.push(subs[i].id)
      else logError('Push send failed:')
    }
  })
  if (dead.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, dead))
  return sent
}

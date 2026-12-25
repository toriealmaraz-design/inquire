import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings } from '@/lib/db/schema'
import { logError } from '@/lib/log'

export type NotificationConfig = {
  deadline24h: boolean
  deadline6h: boolean
  email: boolean
  recipients: string
  weeklyDigest: boolean
}

export const defaultNotificationConfig: NotificationConfig = {
  deadline24h: true,
  deadline6h: true,
  email: false,
  recipients: '',
  weeklyDigest: true,
}

export function sanitizeNotificationConfig(raw: unknown): NotificationConfig {
  if (!raw || typeof raw !== 'object') return defaultNotificationConfig
  const value = raw as Partial<NotificationConfig>
  return {
    deadline24h: value.deadline24h !== false,
    deadline6h: value.deadline6h !== false,
    email: value.email === true,
    recipients: typeof value.recipients === 'string' ? value.recipients.trim().slice(0, 500) : '',
    weeklyDigest: value.weeklyDigest !== false,
  }
}

export async function loadNotificationConfig(): Promise<NotificationConfig> {
  try {
    const [row] = await db.select({ notificationConfig: settings.notificationConfig }).from(settings).where(eq(settings.id, 1)).limit(1)
    return sanitizeNotificationConfig(row?.notificationConfig)
  } catch (error) {
    logError('Notification config load failed:')
    return defaultNotificationConfig
  }
}

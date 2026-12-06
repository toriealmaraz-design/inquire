import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { defaultPricingConfig, loadPricingConfig, sanitizePricingConfig } from '@/lib/quote'
import { defaultNotificationConfig, loadNotificationConfig, sanitizeNotificationConfig } from '@/lib/notifications'
import { defaultOperationsConfig, loadOperationsConfig, sanitizeOperationsConfig } from '@/lib/operations'

export const runtime = 'nodejs'

export async function GET() {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response
  const [pricingConfig, notificationConfig, operationsConfig] = await Promise.all([loadPricingConfig(), loadNotificationConfig(), loadOperationsConfig()])
  return NextResponse.json({ pricingConfig, notificationConfig, operationsConfig, defaults: { pricingConfig: defaultPricingConfig, notificationConfig: defaultNotificationConfig, operationsConfig: defaultOperationsConfig } })
}

export async function PATCH(request: Request) {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })

  const updates: Partial<typeof settings.$inferInsert> = { updatedAt: new Date() }
  if (body.pricingConfig !== undefined) {
    const pricing = sanitizePricingConfig(body.pricingConfig)
    if (pricing.categories.some((category) => category.lowRate < 0 || category.highRate < category.lowRate) || pricing.maxVolume < 1 || pricing.maxVolume > 200) {
      return NextResponse.json({ error: 'Check the pricing rates: the high rate must be at least the low rate, and volume must be 1–200.' }, { status: 400 })
    }
    if (pricing.deadlines.some((deadline) => deadline.multiplier < 0.1 || deadline.multiplier > 5)) {
      return NextResponse.json({ error: 'Deadline multipliers must be between 0.1 and 5.' }, { status: 400 })
    }
    updates.pricingConfig = pricing
  }
  if (body.notificationConfig !== undefined) {
    updates.notificationConfig = sanitizeNotificationConfig(body.notificationConfig)
  }
  if (body.operationsConfig !== undefined) {
    updates.operationsConfig = sanitizeOperationsConfig(body.operationsConfig)
  }
  if (Object.keys(updates).length === 1) return NextResponse.json({ error: 'Nothing to save.' }, { status: 400 })

  await db.insert(settings).values({ id: 1, ...updates }).onConflictDoUpdate({ target: settings.id, set: updates })
  await audit({ actor: user, action: 'settings.update', entity: 'settings', entityId: 1, detail: { keys: Object.keys(updates).filter((key) => key !== 'updatedAt') }, request })

  const [pricingConfig, notificationConfig, operationsConfig] = await Promise.all([loadPricingConfig(), loadNotificationConfig(), loadOperationsConfig()])
  return NextResponse.json({ pricingConfig, notificationConfig, operationsConfig })
}

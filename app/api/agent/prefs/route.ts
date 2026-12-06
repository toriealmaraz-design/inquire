import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { getStaffUser } from '@/lib/auth'
import { audit } from '@/lib/audit'
import type { NotificationPrefKey } from '@/lib/notify'

const KEYS: NotificationPrefKey[] = ['briefFromLink', 'ticketAssigned', 'payoutSent']

/** Own notification preferences (stored in profile.notificationPrefs). */
export async function POST(request: Request) {
  const user = await getStaffUser()
  if (!user) return NextResponse.json({ error: 'Staff sign-in required.' }, { status: 403 })

  const body = await request.json().catch(() => null)
  const prefs = (body?.prefs && typeof body.prefs === 'object' ? body.prefs : {}) as Record<string, unknown>
  const prevProfile = (user.profile && typeof user.profile === 'object' ? user.profile : {}) as Record<string, unknown>
  const prevPrefs = (prevProfile.notificationPrefs && typeof prevProfile.notificationPrefs === 'object'
    ? prevProfile.notificationPrefs : {}) as Record<string, unknown>
  const nextPrefs: Record<string, boolean> = { ...(prevPrefs as Record<string, boolean>) }
  for (const key of KEYS) {
    if (typeof prefs[key] === 'boolean') nextPrefs[key] = prefs[key] as boolean
  }

  await db.update(users)
    .set({ profile: { ...prevProfile, notificationPrefs: nextPrefs }, updatedAt: new Date() })
    .where(eq(users.id, user.id))
  await audit({ actor: user, action: 'profile.prefs_update', entity: 'user', entityId: user.id, detail: { prefs: nextPrefs }, request })
  return NextResponse.json({ ok: true, prefs: nextPrefs })
}

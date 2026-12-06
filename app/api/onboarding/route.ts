import { NextResponse } from 'next/server'
import { eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { payoutDetails, users } from '@/lib/db/schema'
import { getUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { isField } from '@/lib/fields'
import { sendPush } from '@/lib/push'
import { notifyUsers } from '@/lib/notify'
import { audit } from '@/lib/audit'
import { consumeRateLimit } from '@/lib/rate-limit'
import { recomputeAccess } from '@/lib/modes'
import { INTEGRITY_POLICY_VERSION, REFERRAL_RULES_VERSION } from '@/lib/referral-rules'

export const runtime = 'nodejs'

const str = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
const list = (v: unknown, max = 40, n = 60) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').map((x) => x.trim().slice(0, n)).filter(Boolean).slice(0, max) : [])
const num = (v: unknown, lo: number, hi: number) => {
  const x = Number(v)
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : null
}
const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '')
const NETWORKS = ['MTN', 'Telecel', 'AirtelTigo', 'Mobile Money']
const SHARE_CHANNELS = ['WhatsApp', 'TikTok', 'Campus', 'Other']

/**
 * Onboarding wizard submit. The server is the only authority on modes,
 * statuses, roles and payout details — any role/status/rate fields in
 * the body are ignored.
 */
export async function POST(request: Request) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  if (user.status === 'rejected' || user.status === 'disabled') {
    return NextResponse.json({ error: 'This account is not active.' }, { status: 403 })
  }

  const limit = await consumeRateLimit(`onboarding:${user.id}`, 10, 3600)
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many submissions just now. Please try again shortly.' }, { status: 429 })
  }

  const b = await request.json().catch(() => null)
  if (!b || typeof b !== 'object') return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })

  const modes = (b.modes && typeof b.modes === 'object' ? b.modes : {}) as { referrer?: unknown; worker?: boolean }
  const wantWorker = modes.worker === true
  const wantReferrer = modes.referrer === true
  if (!wantWorker && !wantReferrer) {
    return NextResponse.json({ error: 'Choose how you want to participate: Referrer, Worker, or both.' }, { status: 400 })
  }
  if (b.agreeConfidential !== true) {
    return NextResponse.json({ error: 'Please accept the confidentiality agreement.' }, { status: 400 })
  }

  const basics = (b.basics && typeof b.basics === 'object' ? b.basics : {}) as Record<string, unknown>
  const fullName = str(basics.fullName, 120) || user.name
  if (fullName.trim().length < 2) return NextResponse.json({ error: 'Add your full name.' }, { status: 400 })
  const phone = str(basics.phone, 30)
  if (phone.replace(/\D/g, '').length < 9) return NextResponse.json({ error: 'Add a phone number the team can reach you on.' }, { status: 400 })
  const whatsapp = str(basics.whatsapp, 30) || phone

  const prevWorkerStatus = user.workerStatus || 'none'
  const prevReferrerStatus = user.referrerStatus || 'none'

  // ---- Worker application ----
  let workerProfile: Record<string, unknown> | null = null
  let primaryField: string | null = null
  if (wantWorker) {
    const w = (b.worker && typeof b.worker === 'object' ? b.worker : {}) as Record<string, unknown>
    const fields = list(w.fields, 3).filter(isField)
    const resolvedPrimary = isField(w.primaryField) ? w.primaryField : fields[0]
    if (!fields.length || !resolvedPrimary) return NextResponse.json({ error: 'Pick at least one field you work in.' }, { status: 400 })
    const skills = list(w.skills, 60)
    if (skills.length < 2) return NextResponse.json({ error: 'Pick at least two skills.' }, { status: 400 })
    const levels = list(w.levels, 6)
    if (!levels.length) return NextResponse.json({ error: 'Choose the levels you can work at.' }, { status: 400 })
    const days = list(w.days, 7)
    if (!days.length) return NextResponse.json({ error: 'Pick the days you are available.' }, { status: 400 })
    const newlyRequested = prevWorkerStatus === 'none' || prevWorkerStatus === 'rejected'
    if (newlyRequested && w.agreeIntegrity !== true) {
      return NextResponse.json({ error: 'Please accept the integrity policy to apply as a worker.' }, { status: 400 })
    }
    primaryField = resolvedPrimary
    workerProfile = {
      lanes: fields,
      primaryField: resolvedPrimary,
      skills,
      otherSkills: str(w.otherSkills, 300),
      subjects: list(w.subjects, 20),
      levels,
      citationStyles: list(w.citationStyles, 10),
      tools: list(w.tools, 40),
      experienceYears: num(w.experienceYears, 0, 40),
      hoursPerWeek: num(w.hoursPerWeek, 1, 80),
      days,
      urgentOk: w.urgentOk === true,
      maxJobs: num(w.maxJobs, 1, 20),
      preferredHours: str(w.preferredHours, 120),
      portfolio: str(w.portfolio, 300),
      sampleText: str(w.sampleText, 2000),
      ...(newlyRequested ? { agreedIntegrityAt: new Date().toISOString(), agreedIntegrityVersion: INTEGRITY_POLICY_VERSION } : {}),
      submittedAt: new Date().toISOString(),
    }
  }

  // ---- Referrer application ----
  let referrerProfile: Record<string, unknown> | null = null
  let payout: { method: string; number: string } | null = null
  if (wantReferrer) {
    const r = (b.referrer && typeof b.referrer === 'object' ? b.referrer : {}) as Record<string, unknown>
    const channels = list(r.shareChannels, 6).filter((c) => SHARE_CHANNELS.includes(c))
    if (!channels.length) return NextResponse.json({ error: 'Tell us how you plan to share your link.' }, { status: 400 })
    const newlyRequested = prevReferrerStatus === 'none' || prevReferrerStatus === 'rejected' || prevReferrerStatus === 'pending'
    if (newlyRequested) {
      if (r.agreeRules !== true) return NextResponse.json({ error: 'Please accept the referral rules to continue.' }, { status: 400 })
      const network = str(r.payoutNetwork, 40)
      if (!NETWORKS.includes(network)) return NextResponse.json({ error: 'Choose your Mobile Money network.' }, { status: 400 })
      const number = digits(r.payoutNumber)
      const confirm = digits(r.payoutNumberConfirm)
      if (number.length < 9 || number.length > 15) return NextResponse.json({ error: 'Enter a valid Mobile Money number.' }, { status: 400 })
      if (confirm !== number) return NextResponse.json({ error: 'The payout numbers do not match. Type the number twice to be sure it is right.' }, { status: 400 })
      payout = { method: network, number }
    }
    referrerProfile = {
      shareChannels: channels,
      ...(newlyRequested ? { agreedRulesAt: new Date().toISOString(), agreedRulesVersion: REFERRAL_RULES_VERSION } : {}),
      submittedAt: new Date().toISOString(),
    }
  }

  const first = !user.onboardedAt
  const existingProfile = (user.profile && typeof user.profile === 'object' ? user.profile : {}) as Record<string, unknown>
  const profile: Record<string, unknown> = {
    ...existingProfile,
    phone,
    whatsapp,
    displayName: str(basics.displayName, 80) || fullName,
    photoUrl: str(basics.photoUrl, 500) || (existingProfile.photoUrl as string) || '',
    city: str(basics.city, 60),
    education: str(basics.education, 40),
    institution: str(basics.institution, 120),
    programme: str(basics.programme, 120),
    bio: str(basics.bio, 800),
    agreeConfidential: true,
    submittedAt: new Date().toISOString(),
  }
  // Legacy worker keys stay mirrored for existing consumers (triage/assign), payout keys never do.
  if (workerProfile) {
    profile.fields = workerProfile.lanes
    profile.primaryField = workerProfile.primaryField
    profile.skills = workerProfile.skills
    profile.otherSkills = workerProfile.otherSkills
    profile.subjects = workerProfile.subjects
    profile.levels = workerProfile.levels
    profile.citationStyles = workerProfile.citationStyles
    profile.tools = workerProfile.tools
    profile.experienceYears = workerProfile.experienceYears
    profile.hoursPerWeek = workerProfile.hoursPerWeek
    profile.days = workerProfile.days
    profile.urgentOk = workerProfile.urgentOk
    profile.maxJobs = workerProfile.maxJobs
    profile.portfolio = workerProfile.portfolio
  }
  delete profile.momoNumber
  delete profile.momoNetwork

  const updates: Record<string, unknown> = {
    profile,
    name: fullName.trim().slice(0, 120),
    onboardedAt: new Date(),
    updatedAt: new Date(),
  }
  if (primaryField) updates.field = primaryField

  if (wantWorker) {
    updates.workerProfile = { ...((user as { workerProfile?: Record<string, unknown> }).workerProfile || {}), ...workerProfile }
    if (prevWorkerStatus === 'none' || prevWorkerStatus === 'rejected') updates.workerStatus = 'pending'
  }
  if (wantReferrer) {
    updates.referrerProfile = { ...((user as { referrerProfile?: Record<string, unknown> }).referrerProfile || {}), ...referrerProfile }
    if (prevReferrerStatus === 'none' || prevReferrerStatus === 'rejected' || prevReferrerStatus === 'pending') {
      // Referrer auto-approves once the email is verified.
      let verified = false
      try {
        const supabase = await createClient()
        const { data } = await supabase.auth.getUser()
        verified = !!data.user?.email_confirmed_at
      } catch {}
      updates.referrerStatus = verified ? 'approved' : 'pending'
    }
  }

  await db.update(users).set(updates).where(eq(users.id, user.id))

  if (payout) {
    await db.insert(payoutDetails)
      .values({ userId: user.id, method: payout.method, number: payout.number, updatedAt: new Date() })
      .onConflictDoUpdate({ target: payoutDetails.userId, set: { method: payout.method, number: payout.number, updatedAt: new Date() } })
    await audit({ actor: user, action: 'payout_details.update', entity: 'user', entityId: user.id, detail: { method: payout.method }, request })
    await notifyUsers([user.id], { title: 'Payout details updated', body: `Your Mobile Money number (${payout.method}) was saved. If this was not you, contact an admin immediately.`, url: '/agent/dashboard', tag: 'payout' })
  }

  const derived = await recomputeAccess(user.id)

  const newlyPending = updates.workerStatus === 'pending' || updates.referrerStatus === 'pending'
  if (first || newlyPending) {
    try {
      const admins = await db.select({ id: users.id }).from(users)
        .where(eq(users.role, 'super_admin'))
      sendPush({ userIds: admins.map((a) => a.id) }, { title: 'Onboarding completed', body: `${fullName} finished their profile (${[wantReferrer && 'Referrer', wantWorker && 'Worker'].filter(Boolean).join(' + ')}).`, url: '/dashboard?tab=Applications' }).catch(() => {})
      const reviewers = await db.select({ id: users.id }).from(users)
        .where(inArray(users.role, ['super_admin', 'admin', 'academic_lead', 'it_graphics_lead']))
      await notifyUsers(
        reviewers.filter((u) => u.id !== user.id).map((u) => u.id),
        { title: `New application: ${fullName}`, body: [wantReferrer && 'Referrer', wantWorker && 'Worker'].filter(Boolean).join(' + '), url: '/dashboard?tab=Applications', tag: 'application' },
      )
    } catch (error) {
      console.error('Onboarding notify failed:', error)
    }
  }

  return NextResponse.json({ ok: true, role: derived?.role ?? user.role, status: derived?.status ?? user.status })
}

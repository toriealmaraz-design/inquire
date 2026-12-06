import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { getUser } from '@/lib/auth'
import { consumeRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'

const str = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
const list = (v: unknown, max = 40, n = 60) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').map((x) => x.trim().slice(0, n)).filter(Boolean).slice(0, max) : [])

/** Own onboarding progress: modes requested so far + saved draft profiles. */
export async function GET() {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  return NextResponse.json({
    referrerStatus: user.referrerStatus || 'none',
    workerStatus: user.workerStatus || 'none',
    workerProfile: user.workerProfile ?? null,
    referrerProfile: user.referrerProfile ?? null,
    profile: user.profile ?? null,
  })
}

/**
 * Save wizard progress (partial). Sanitizes and merges into the profile
 * JSON fields only — never roles, statuses, rates or payout numbers.
 */
export async function POST(request: Request) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  if (user.status === 'rejected' || user.status === 'disabled') {
    return NextResponse.json({ error: 'This account is not active.' }, { status: 403 })
  }
  const limit = await consumeRateLimit(`onboarding-draft:${user.id}`, 30, 3600)
  if (!limit.allowed) return NextResponse.json({ error: 'Too many saves. Try again shortly.' }, { status: 429 })

  const b = await request.json().catch(() => null)
  if (!b || typeof b !== 'object') return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })

  const updates: Record<string, unknown> = { updatedAt: new Date() }

  const basics = (b.basics && typeof b.basics === 'object' ? b.basics : {}) as Record<string, unknown>
  if (Object.keys(basics).length) {
    const prev = (user.profile && typeof user.profile === 'object' ? user.profile : {}) as Record<string, unknown>
    updates.profile = {
      ...prev,
      phone: str(basics.phone, 30) || prev.phone,
      whatsapp: str(basics.whatsapp, 30) || prev.whatsapp,
      displayName: str(basics.displayName, 80) || prev.displayName,
      photoUrl: str(basics.photoUrl, 500) || prev.photoUrl,
      city: str(basics.city, 60),
      education: str(basics.education, 40),
      institution: str(basics.institution, 120),
      programme: str(basics.programme, 120),
      bio: str(basics.bio, 800),
    }
    delete (updates.profile as Record<string, unknown>).momoNumber
    delete (updates.profile as Record<string, unknown>).momoNetwork
  }

  const worker = (b.worker && typeof b.worker === 'object' ? b.worker : null) as Record<string, unknown> | null
  if (worker) {
    const prev = (user.workerProfile && typeof user.workerProfile === 'object' ? user.workerProfile : {}) as Record<string, unknown>
    updates.workerProfile = {
      ...prev,
      lanes: list(worker.lanes ?? worker.fields, 3),
      primaryField: str(worker.primaryField, 30),
      skills: list(worker.skills, 60),
      otherSkills: str(worker.otherSkills, 300),
      subjects: list(worker.subjects, 20),
      levels: list(worker.levels, 6),
      citationStyles: list(worker.citationStyles, 10),
      tools: list(worker.tools, 40),
      experienceYears: Number.isFinite(Number(worker.experienceYears)) ? Number(worker.experienceYears) : prev.experienceYears,
      hoursPerWeek: Number.isFinite(Number(worker.hoursPerWeek)) ? Number(worker.hoursPerWeek) : prev.hoursPerWeek,
      days: list(worker.days, 7),
      urgentOk: worker.urgentOk === true,
      maxJobs: Number.isFinite(Number(worker.maxJobs)) ? Number(worker.maxJobs) : prev.maxJobs,
      preferredHours: str(worker.preferredHours, 120),
      portfolio: str(worker.portfolio, 300),
      sampleText: str(worker.sampleText, 2000),
      draft: true,
    }
  }

  const referrer = (b.referrer && typeof b.referrer === 'object' ? b.referrer : null) as Record<string, unknown> | null
  if (referrer) {
    const prev = (user.referrerProfile && typeof user.referrerProfile === 'object' ? user.referrerProfile : {}) as Record<string, unknown>
    updates.referrerProfile = {
      ...prev,
      shareChannels: list(referrer.shareChannels, 6),
      draft: true,
    }
  }

  await db.update(users).set(updates).where(eq(users.id, user.id))
  return NextResponse.json({ ok: true })
}

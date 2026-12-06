import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { manualFeedback } from '@/lib/db/schema'
import { getStaffUser } from '@/lib/auth'
import { audienceForRole } from '@/lib/manual-md'
import { consumeRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const user = await getStaffUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const limit = await consumeRateLimit(`manual:fb:${user.id}`, 20, 3600)
  if (!limit.allowed) return NextResponse.json({ error: 'Too much feedback just now.' }, { status: 429 })

  const body = await request.json().catch(() => null)
  const slug = typeof body?.slug === 'string' ? body.slug.trim().slice(0, 80) : ''
  if (!/^[a-z0-9-]+$/.test(slug) || typeof body?.helpful !== 'boolean') {
    return NextResponse.json({ error: 'Send a page slug and whether it was helpful.' }, { status: 400 })
  }
  const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : ''
  await db.insert(manualFeedback).values({
    slug,
    audience: audienceForRole(user.role),
    helpful: body.helpful,
    reason: reason || null,
    userId: user.id,
  })
  return NextResponse.json({ ok: true })
}

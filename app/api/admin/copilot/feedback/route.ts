import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { copilotFeedback } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { consumeRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'

/** Thumbs up/down + wrong-answer reports from the copilot panel. */
export async function POST(request: Request) {
  const allowed = await guard('view_assigned_tickets')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const limit = await consumeRateLimit(`agent:copilot-fb:${user.id}`, 20, 3600)
  if (!limit.allowed) return NextResponse.json({ error: 'Feedback limit reached for now.' }, { status: 429 })

  const body = await request.json().catch(() => null)
  const rating = body?.rating === 'up' ? 'thumbs_up' : body?.rating === 'down' ? 'thumbs_down' : body?.rating === 'report' ? 'report' : null
  const question = typeof body?.question === 'string' ? body.question.trim().slice(0, 2000) : ''
  if (!rating || !question) return NextResponse.json({ error: 'Send a rating and the question.' }, { status: 400 })
  const answer = typeof body?.answer === 'string' ? body.answer.slice(0, 4000) : null
  const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : null

  await db.insert(copilotFeedback).values({ userId: user.id, question, answer, rating, reason })
  return NextResponse.json({ ok: true })
}

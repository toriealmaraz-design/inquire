import { NextResponse } from 'next/server'
import { clientIp } from '@/lib/audit'
import { recordFeedback } from '@/lib/nexa-retrieval'
import { consumeRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const rating = body?.rating === 'up' || body?.rating === 'down' ? body.rating : null
  const question = typeof body?.question === 'string' ? body.question.trim().slice(0, 300) : ''
  const answer = typeof body?.answer === 'string' ? body.answer.trim().slice(0, 1200) : ''
  if (!rating || !question || !answer) return NextResponse.json({ error: 'A rating, question and answer are required.' }, { status: 400 })

  const ip = clientIp(request) || 'unknown'
  const limit = await consumeRateLimit(`nexa:feedback:${ip}`, 60, 3600)
  if (!limit.allowed) return NextResponse.json({ error: 'Too many feedback submissions just now.' }, { status: 429 })

  const confidence = typeof body?.confidence === 'number' && Number.isFinite(body.confidence) ? body.confidence : null
  const stored = await recordFeedback({ question, answer, rating, confidence })
  return NextResponse.json({ ok: stored }, { status: stored ? 200 : 503 })
}

import { NextResponse } from 'next/server'
import { runPromotionMaintenance } from '@/lib/promotions'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Daily promotion maintenance (Vercel cron, see vercel.json): creates the
 * previous month's GMT snapshot if missing, finalizes snapshots past
 * their dispute window (raising eligible/demotion cases), and confirms or
 * reverts ended probations. Idempotent — safe to re-run.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const summary = await runPromotionMaintenance()
    console.log('Promotion maintenance:', summary)
    return NextResponse.json({ ok: true, ...summary })
  } catch (error) {
    console.error('Promotion maintenance failed:', error)
    return NextResponse.json({ error: 'Promotion maintenance failed.' }, { status: 500 })
  }
}

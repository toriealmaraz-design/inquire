import { NextResponse } from 'next/server'
import { guard } from '@/lib/authz-server'
import { latestDigest } from '@/lib/agents/digest'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const allowed = await guard('manage_tickets')
  if (!allowed.ok) return allowed.response
  try {
    const digest = await latestDigest()
    return NextResponse.json({ digest })
  } catch (error) {
    console.error('Morning digest load failed:', error)
    return NextResponse.json({ error: 'Could not load the morning digest.' }, { status: 500 })
  }
}

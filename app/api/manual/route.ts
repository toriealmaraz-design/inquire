import { NextResponse } from 'next/server'
import { getStaffUser } from '@/lib/auth'
import { audienceForRole, manualIndex, searchManual } from '@/lib/manual-md'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Own-audience manual index (or search results with ?q=). */
export async function GET(request: Request) {
  const user = await getStaffUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const audience = audienceForRole(user.role)
  const q = new URL(request.url).searchParams.get('q') || ''
  if (q.trim().length >= 2) {
    return NextResponse.json({ audience, results: searchManual(audience, q) })
  }
  return NextResponse.json({ audience, pages: manualIndex(audience) })
}

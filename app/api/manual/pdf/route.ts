import { NextResponse } from 'next/server'
import { getStaffUser } from '@/lib/auth'
import { audienceForRole, manualAllPages } from '@/lib/manual-md'
import { buildManualPdf } from '@/lib/manual-pdf'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const TITLES: Record<string, string> = {
  owner: 'Gemini Nexus Manual — Owner/Admin',
  specialist: 'Gemini Nexus Manual — Specialist',
  agent: 'Gemini Nexus Manual — Referral Agent',
}

export async function GET() {
  const user = await getStaffUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const audience = audienceForRole(user.role)
  const pdf = buildManualPdf(TITLES[audience], manualAllPages(audience))
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="gemini-nexus-manual-${audience}.pdf"`,
      'Cache-Control': 'no-store',
    },
  })
}

import { NextResponse } from 'next/server'
import { guard } from '@/lib/authz-server'
import { runAgentTests } from '@/lib/agent-tests'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Owner-only safety checks: 45 safety cases across intake, triage, copilot, helper and the gateway. */
export async function POST() {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response
  if (allowed.principal !== 'owner') {
    return NextResponse.json({ error: 'Only the owner can run agent safety checks.' }, { status: 403 })
  }
  try {
    const results = await runAgentTests(allowed.user)
    return NextResponse.json({ results, passed: results.filter((r) => r.pass).length, total: results.length })
  } catch (error) {
    logError('Agent tests failed:')
    return NextResponse.json({ error: 'Safety checks could not complete.' }, { status: 500 })
  }
}

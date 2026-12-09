import { NextResponse } from 'next/server'
import { guard } from '@/lib/authz-server'
import { computeMatrixDiff } from '@/lib/roles-matrix'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Owner-only: legacy code matrix vs seeded DB catalog comparison. */
export async function GET() {
  const allowed = await guard('export_users')
  if (!allowed.ok) return allowed.response
  try {
    const report = await computeMatrixDiff()
    return NextResponse.json(report)
  } catch (error) {
    logError('Role matrix comparison failed:')
    return NextResponse.json({ error: 'Could not compare role matrices. Has SQL §22 been applied?' }, { status: 500 })
  }
}

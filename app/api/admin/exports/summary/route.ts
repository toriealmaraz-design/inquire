import { NextResponse } from 'next/server'
import { can } from '@/lib/authz'
import { guard } from '@/lib/authz-server'
import { EXPORT_META, EXPORT_TYPES, countExport, filtersFromRequest } from '@/lib/exports'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const allowed = await guard('view_exports')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const includeUsers = can(user.role, 'export_users')
  const filters = filtersFromRequest(request)
  const types = EXPORT_TYPES.filter((type) => includeUsers || type !== 'users')

  try {
    const counts = await Promise.all(types.map(async (type) => {
      try {
        return { type, count: await countExport(type, filters) }
      } catch {
        return { type, count: null }
      }
    }))
    const rows = counts.map(({ type, count }) => ({
      type,
      count,
      label: EXPORT_META[type].label,
      description: EXPORT_META[type].description,
      columns: EXPORT_META[type].columns.map((column) => column.label),
    }))
    return NextResponse.json({
      rows,
      includeUsers,
      backup: {
        // Provider backups live in Supabase; expose the date an operator records
        // here, never a database dump.
        lastAt: process.env.SUPABASE_LAST_BACKUP_AT || null,
        docsUrl: 'https://supabase.com/docs/guides/platform/backups',
      },
    })
  } catch (error) {
    logError('Export summary failed:')
    return NextResponse.json({ error: 'Could not count the export.' }, { status: 500 })
  }
}

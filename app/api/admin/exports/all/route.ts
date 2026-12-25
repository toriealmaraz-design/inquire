import { NextResponse } from 'next/server'
import { can } from '@/lib/authz'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { consumeRateLimit } from '@/lib/rate-limit'
import { EXPORT_TYPES, filtersFromRequest, fullArchiveEntries } from '@/lib/exports'
import { zipStream } from '@/lib/zip'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const allowed = await guard('view_exports')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const limit = await consumeRateLimit(`export:${user.id}`, 6, 3600)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Export limit reached. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} minute(s).` },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    )
  }

  const filters = filtersFromRequest(request)
  const includeUsers = can(user.role, 'export_users')
  const types = EXPORT_TYPES.filter((type) => includeUsers || type !== 'users')

  try {
    await audit({
      actor: user,
      action: 'export.archive',
      entity: 'export',
      entityId: 'all',
      detail: { filters, tables: types, includeUsers },
      request,
    })
    const stream = zipStream(fullArchiveEntries(filters, includeUsers))
    const date = new Date().toISOString().slice(0, 10)
    return new Response(stream, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="gemini-nexus-export-${date}.zip"`,
        'Cache-Control': 'no-store',
        'X-Export-Tables': types.join(','),
      },
    })
  } catch (error) {
    logError('Full archive failed:')
    return NextResponse.json({ error: 'Could not build the archive.' }, { status: 500 })
  }
}

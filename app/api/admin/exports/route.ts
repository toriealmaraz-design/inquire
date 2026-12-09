import { NextResponse } from 'next/server'
import { can } from '@/lib/authz'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { consumeRateLimit } from '@/lib/rate-limit'
import {
  EXPORT_META,
  EXPORT_TYPES,
  countExport,
  csvChunks,
  exportFilename,
  filtersFromRequest,
  jsonChunks,
  type ExportType,
} from '@/lib/exports'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

function streamFrom(generator: AsyncGenerator<Uint8Array>): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await generator.next()
      if (done) controller.close()
      else if (value) controller.enqueue(value)
    },
    async cancel() {
      await generator.return(undefined)
    },
  })
}

export async function GET(request: Request) {
  const allowed = await guard('view_exports')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const params = new URL(request.url).searchParams
  const type = params.get('type') as ExportType
  if (!EXPORT_TYPES.includes(type)) return NextResponse.json({ error: 'Unknown export type.' }, { status: 400 })
  if (type === 'users' && !can(user.role, 'export_users')) {
    return NextResponse.json({ error: 'Only the owner can export user accounts.' }, { status: 403 })
  }

  const limit = await consumeRateLimit(`export:${user.id}`, 6, 3600)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Export limit reached. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} minute(s).` },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    )
  }

  const filters = filtersFromRequest(request)
  const format = params.get('format') === 'json' ? 'json' : 'csv'

  try {
    const count = await countExport(type, filters)
    await audit({
      actor: user,
      action: 'export.download',
      entity: 'export',
      entityId: type,
      detail: { type, format, filters, rows: count },
      request,
    })
    const stream = format === 'json' ? jsonChunks(type, filters) : csvChunks(type, filters)
    return new Response(streamFrom(stream), {
      headers: {
        'Content-Type': format === 'json' ? 'application/json; charset=utf-8' : 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${exportFilename(type, format)}"`,
        'Cache-Control': 'no-store',
        'X-Export-Rows': String(count),
        'X-Export-Label': EXPORT_META[type].label,
      },
    })
  } catch (error) {
    logError('Export failed:')
    return NextResponse.json({ error: 'Could not build that export.' }, { status: 500 })
  }
}

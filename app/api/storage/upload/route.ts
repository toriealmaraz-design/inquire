import { NextResponse } from 'next/server'
import { apiError } from '@/lib/api-errors'
import { getStaffUser } from '@/lib/auth'
import { createUploadTicket, StorageInputError, validateUploadInput } from '@/lib/storage/r2'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

// Client briefs are submitted without a session; only branding assets are staff-only.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  let input
  try {
    input = validateUploadInput(body)
  } catch (error) {
    return apiError(400, error instanceof StorageInputError ? error.message : 'That upload request was not valid. Please choose the file again.', { label: 'storage.upload', cause: error })
  }

  if (input.scope === 'site-assets') {
    const me = await getStaffUser()
    if (!me) return NextResponse.json({ error: 'Staff access required.' }, { status: 403 })
  }

  try {
    const ticket = await createUploadTicket(input)
    return NextResponse.json(ticket, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    logError('Upload ticket failed:')
    return apiError(500, 'Could not prepare the upload. Please try again.', { label: 'storage.upload', cause: error })
  }
}

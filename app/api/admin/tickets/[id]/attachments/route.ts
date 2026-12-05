import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { submissions, uploads } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { can } from '@/lib/authz'
import { audit } from '@/lib/audit'
import { recordTicketEvent } from '@/lib/ticket-events'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'

const MAX_BYTES = 15 * 1024 * 1024
const ALLOWED = /\.(pdf|png|jpe?g|webp|gif|docx?|xlsx?|pptx?|txt|csv|zip|rar|7z|mp3|mp4|mov|webm)$/i

function safeName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'attachment'
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('update_assigned_ticket')
  if (!allowed.ok) return allowed.response
  const { user, principal } = allowed
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })

  const [ticket] = await db.select({ id: submissions.id, ticketId: submissions.ticketId, assignedTo: submissions.assignedTo }).from(submissions).where(eq(submissions.id, id)).limit(1)
  if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
  if (principal === 'specialist' && ticket.assignedTo !== user.id) {
    return NextResponse.json({ error: 'This ticket is not assigned to you.' }, { status: 403 })
  }

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: 'Choose a file to attach.' }, { status: 400 })
  if (file.size <= 0) return NextResponse.json({ error: 'That file is empty.' }, { status: 400 })
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'Attachments must be 15 MB or smaller.' }, { status: 400 })
  if (!ALLOWED.test(file.name)) return NextResponse.json({ error: 'That file type is not allowed.' }, { status: 400 })

  const supabase = await createClient()
  const path = `tickets/${ticket.ticketId}/${Date.now()}-${safeName(file.name)}`
  const bytes = Buffer.from(await file.arrayBuffer())
  const { error } = await supabase.storage.from('uploads').upload(path, bytes, {
    contentType: file.type || 'application/octet-stream',
    cacheControl: '3600',
    upsert: false,
  })
  if (error) {
    console.error('Ticket attachment upload failed:', error)
    return NextResponse.json({ error: 'The file could not be uploaded.' }, { status: 500 })
  }
  const { data } = supabase.storage.from('uploads').getPublicUrl(path)

  const [row] = await db.insert(uploads).values({
    submissionId: id,
    fileName: file.name.slice(0, 255),
    fileUrl: data.publicUrl,
    fileType: file.type || null,
    fileSize: file.size,
    uploadedBy: 'agent',
    userId: user.id,
  }).returning()

  await recordTicketEvent({ submissionId: id, actor: user, type: 'attachment', toValue: file.name })
  await audit({ actor: user, action: 'ticket.attachment', entity: 'submission', entityId: id, detail: { fileName: file.name, fileSize: file.size }, request })

  return NextResponse.json({ ok: true, file: row })
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('update_assigned_ticket')
  if (!allowed.ok) return allowed.response
  if (!can(allowed.user.role, 'manage_tickets')) {
    return NextResponse.json({ error: 'Only an admin can remove attachments.' }, { status: 403 })
  }
  const id = Number((await context.params).id)
  const uploadId = Number(new URL(request.url).searchParams.get('uploadId') || 0)
  if (!Number.isInteger(id) || id < 1 || !Number.isInteger(uploadId) || uploadId < 1) {
    return NextResponse.json({ error: 'Invalid attachment.' }, { status: 400 })
  }

  const [row] = await db.select().from(uploads).where(eq(uploads.id, uploadId)).limit(1)
  if (!row || row.submissionId !== id) return NextResponse.json({ error: 'Attachment not found.' }, { status: 404 })

  const marker = '/uploads/'
  if (row.fileUrl.includes(marker)) {
    const path = decodeURIComponent(row.fileUrl.split(marker)[1].split('?')[0])
    const supabase = await createClient()
    await supabase.storage.from('uploads').remove([path])
  }
  await db.delete(uploads).where(eq(uploads.id, uploadId))
  await recordTicketEvent({ submissionId: id, actor: allowed.user, type: 'attachment_removed', fromValue: row.fileName })
  await audit({ actor: allowed.user, action: 'ticket.attachment_delete', entity: 'submission', entityId: id, detail: { fileName: row.fileName }, request })

  return NextResponse.json({ ok: true })
}

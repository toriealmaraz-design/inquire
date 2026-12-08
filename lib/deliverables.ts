import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { deliverableFiles, submissions } from '@/lib/db/schema'
import type { AppUser } from '@/lib/auth'
import { isLeadRole, principalOf } from '@/lib/authz'
import { loadOperationsConfig } from '@/lib/operations'

/**
 * Deliverables domain helpers (Stage deliverables flow): file-type
 * allowlist with content (magic-byte) verification, contact stripping for
 * notes, ticket scoping, and review permission rules. All enforcement is
 * server-side; the client is never trusted for type or identity.
 */

export type DeliverableFamily = 'pdf' | 'zip' | 'ole' | 'png' | 'jpeg' | 'gif' | 'webp' | 'avif' | 'heic' | 'text'

const FAMILY_BY_MIME_EXT: Array<{ mime: string; exts: string[]; family: DeliverableFamily }> = [
  { mime: 'application/pdf', exts: ['pdf'], family: 'pdf' },
  { mime: 'application/msword', exts: ['doc'], family: 'ole' },
  { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', exts: ['docx'], family: 'zip' },
  { mime: 'application/vnd.ms-excel', exts: ['xls'], family: 'ole' },
  { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', exts: ['xlsx'], family: 'zip' },
  { mime: 'application/vnd.ms-powerpoint', exts: ['ppt'], family: 'ole' },
  { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', exts: ['pptx'], family: 'zip' },
  { mime: 'application/zip', exts: ['zip'], family: 'zip' },
  { mime: 'application/x-zip-compressed', exts: ['zip'], family: 'zip' },
  { mime: 'image/png', exts: ['png'], family: 'png' },
  { mime: 'image/jpeg', exts: ['jpg', 'jpeg'], family: 'jpeg' },
  { mime: 'image/webp', exts: ['webp'], family: 'webp' },
  { mime: 'image/gif', exts: ['gif'], family: 'gif' },
  { mime: 'image/avif', exts: ['avif'], family: 'avif' },
  { mime: 'image/heic', exts: ['heic', 'heif'], family: 'heic' },
  { mime: 'image/heif', exts: ['heic', 'heif'], family: 'heic' },
  { mime: 'text/plain', exts: ['txt', 'csv', 'md'], family: 'text' },
  { mime: 'text/markdown', exts: ['md'], family: 'text' },
  { mime: 'text/csv', exts: ['csv'], family: 'text' },
]

function extOf(name: string): string {
  const m = name.toLowerCase().match(/\.([a-z0-9]{1,8})$/)
  return m?.[1] || ''
}

/** Expected content family for a declared MIME + extension, or null when not allowed for deliverables. */
export function expectedFamily(mime: string, filename: string): DeliverableFamily | null {
  const m = (mime || '').split(';')[0].trim().toLowerCase()
  const ext = extOf(filename)
  const hit = FAMILY_BY_MIME_EXT.find((t) => t.mime === m && t.exts.includes(ext))
  return hit?.family || null
}

function startsWith(bytes: Uint8Array, prefix: number[]): boolean {
  return prefix.every((b, i) => bytes[i] === b)
}

function asciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  return [...text].every((ch, i) => bytes[offset + i] === ch.charCodeAt(0))
}

/** Detect the actual content family from the first bytes of a file. */
export function detectFamily(head: Uint8Array): DeliverableFamily | null {
  if (head.length >= 4 && asciiAt(head, 0, '%PDF')) return 'pdf'
  if (head.length >= 4 && startsWith(head, [0x50, 0x4b, 0x03, 0x04])) return 'zip'
  if (head.length >= 4 && startsWith(head, [0xd0, 0xcf, 0x11, 0xe0])) return 'ole'
  if (head.length >= 8 && startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png'
  if (head.length >= 3 && startsWith(head, [0xff, 0xd8, 0xff])) return 'jpeg'
  if (head.length >= 6 && asciiAt(head, 0, 'GIF8')) return 'gif'
  if (head.length >= 12 && asciiAt(head, 0, 'RIFF') && asciiAt(head, 8, 'WEBP')) return 'webp'
  if (head.length >= 12 && asciiAt(head, 4, 'ftyp') && (asciiAt(head, 8, 'avif') || asciiAt(head, 8, 'avis'))) return 'avif'
  if (head.length >= 12 && asciiAt(head, 4, 'ftyp')) {
    const brand = asciiAt(head, 8, 'heic') || asciiAt(head, 8, 'heix') || asciiAt(head, 8, 'hevc')
      || asciiAt(head, 8, 'mif1') || asciiAt(head, 8, 'msf1') || asciiAt(head, 8, 'heif')
    if (brand) return 'heic'
  }
  // Text: no NUL bytes and not a script/executable header.
  if (head.length > 0 && !head.includes(0)) {
    if (startsWith(head, [0x4d, 0x5a]) || startsWith(head, [0x7f, 0x45, 0x4c, 0x46]) || asciiAt(head, 0, '#!')) return null
    return 'text'
  }
  return null
}

/** True when the file's actual content matches its declared type family. */
export function verifyFileContent(head: Uint8Array, mime: string, filename: string): boolean {
  const expected = expectedFamily(mime, filename)
  if (!expected) return false
  return detectFamily(head) === expected
}

/** Remove email addresses and phone-like numbers from free text shown to specialists/clients. */
export function stripContactInfo(text: string): { text: string; stripped: boolean } {
  const before = text
  const cleaned = text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[removed]')
    .replace(/\+233|00233/g, '0')
    .replace(/\b0\d{9}\b/g, '[removed]')
    .replace(/\b\d{10,}\b/g, '[removed]')
  return { text: cleaned, stripped: cleaned !== before }
}

export type TicketReviewFields = {
  id: number
  ticketId: string
  category: string
  status: string | null
  assignedTo: number | null
  submittedBy: number | null
  reviewRound: number
}

export async function loadTicketReviewFields(id: number) {
  const [row] = await db.select({
    id: submissions.id,
    ticketId: submissions.ticketId,
    category: submissions.category,
    status: submissions.status,
    assignedTo: submissions.assignedTo,
    submittedBy: submissions.submittedBy,
    reviewRound: submissions.reviewRound,
  }).from(submissions).where(eq(submissions.id, id)).limit(1)
  return row || null
}

/** Assigned specialists see only their tickets; admins/owner see all (guard() already applied). */
export function canAccessTicket(user: AppUser, ticket: { assignedTo: number | null }): boolean {
  if (principalOf(user.role) === 'specialist') return ticket.assignedTo === user.id
  return principalOf(user.role) === 'owner' || principalOf(user.role) === 'admin'
}

/**
 * Who may approve/request changes: Owner always; Admins within their lane
 * (lane leads are restricted to their field lane); never the submitter
 * (enforced by callers via submittedBy).
 */
export function canReviewTicket(user: AppUser, ticket: { category: string }): boolean {
  const principal = principalOf(user.role)
  if (principal === 'owner') return true
  if (principal !== 'admin') return false
  const isLead = isLeadRole(user.role)
  if (isLead && user.field) return ticket.category === user.field
  return true
}

export const UPLOADABLE_STATUSES = ['Assigned', 'In Progress', 'Revision', 'Changes Requested'] as const

/** Live (non-expired/deleted/rejected) deliverable bytes for a ticket. */
export async function liveDeliverableBytes(submissionId: number): Promise<number> {
  const rows = await db.select({ size: deliverableFiles.sizeBytes }).from(deliverableFiles)
    .where(eq(deliverableFiles.submissionId, submissionId))
  return rows.reduce((sum, r) => sum + Number(r.size || 0), 0)
}

export async function deliverableCaps() {
  const ops = await loadOperationsConfig()
  return {
    maxFileBytes: ops.maxDeliverableMb * 1024 * 1024,
    maxTicketBytes: ops.maxTicketDeliverableMb * 1024 * 1024,
    ops,
  }
}

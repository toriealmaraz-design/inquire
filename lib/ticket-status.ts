export const TICKET_STATUSES = [
  'Pending Quote',
  'Quoted',
  'Assigned',
  'In Progress',
  'In review',
  'Changes Requested',
  'Approved',
  'Revision',
  'Delivered',
  'Paid',
  'Cancelled',
] as const

export type TicketStatus = (typeof TICKET_STATUSES)[number]

export const PAYMENT_METHODS = ['Cash', 'Mobile Money', 'Bank transfer', 'Card', 'Other'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export function isTicketStatus(value: unknown): value is TicketStatus {
  return typeof value === 'string' && (TICKET_STATUSES as readonly string[]).includes(value)
}

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return typeof value === 'string' && (PAYMENT_METHODS as readonly string[]).includes(value)
}

export type BoardColumnId = 'awaiting' | 'inprogress' | 'review' | 'duesoon' | 'overdue' | 'delivered'

export const BOARD_COLUMNS: { id: BoardColumnId; label: string }[] = [
  { id: 'awaiting', label: 'Awaiting quote' },
  { id: 'inprogress', label: 'In progress' },
  { id: 'review', label: 'In review' },
  { id: 'duesoon', label: 'Due soon' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'delivered', label: 'Delivered' },
]

/** Column a ticket belongs to; null hides cancelled tickets from the board. */
export function boardColumnFor(ticket: { status: string | null; dueAt?: string | null }, now = new Date()): BoardColumnId | null {
  const status = ticket.status || ''
  if (/cancel/i.test(status)) return null
  if (/delivered|paid/i.test(status)) return 'delivered'
  if (/^in review$/i.test(status)) return 'review'
  const due = ticket.dueAt ? new Date(ticket.dueAt).getTime() : NaN
  if (Number.isFinite(due)) {
    if (due < now.getTime()) return 'overdue'
    if (due - now.getTime() <= 48 * 3_600_000) return 'duesoon'
  }
  if (!status || /pending quote|quoted/i.test(status)) return 'awaiting'
  return 'inprogress'
}

/** Status written when a card is dropped on a column (due-soon/overdue are time-derived). */
export function statusForBoardColumn(column: BoardColumnId): TicketStatus {
  switch (column) {
    case 'awaiting': return 'Pending Quote'
    case 'delivered': return 'Delivered'
    case 'review': return 'In review'
    default: return 'In Progress'
  }
}

/** Extra revision rounds requested beyond the included allowance. */
export function hasExtraRevisions(revisionCount: number | null | undefined, included: number, status: string | null | undefined) {
  return (revisionCount ?? 0) > included && /revision/i.test(status || '')
}

export function isDeliveredStatus(status: string | null | undefined) {
  return /delivered|complete|paid|cancel/i.test(status || '')
}

export const TICKET_STATUSES = [
  'Pending Quote',
  'Quoted',
  'Assigned',
  'In Progress',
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

export function isDeliveredStatus(status: string | null | undefined) {
  return /delivered|complete|paid|cancel/i.test(status || '')
}

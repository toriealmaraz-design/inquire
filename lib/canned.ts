/**
 * Canned reply templates: defaults returned until the canned_replies table
 * is seeded (SQL section 15), plus placeholder filling shared by the
 * admin drawer. Pure string helpers — safe for client components.
 */

export type CannedTemplate = {
  id: number | string
  title: string
  body: string
  isActive?: boolean
}

export const GUIDANCE_TEMPLATE_TITLE = 'Guidance only — not finished work'

export const DEFAULT_CANNED_REPLIES: CannedTemplate[] = [
  {
    id: 'seed-quote',
    title: 'Quote sent',
    body: 'Hello, here is your quote for ticket {{ticket_id}}: GHS {{price}}. Reply to confirm and we will get started before {{deadline}}.',
  },
  {
    id: 'seed-details',
    title: 'Need more details',
    body: 'Thanks for your brief on ticket {{ticket_id}}. Could you share a little more detail about your topic, deadline and any materials you already have? That will help us quote accurately.',
  },
  {
    id: 'seed-delivered',
    title: 'Delivered',
    body: 'Your work for ticket {{ticket_id}} is ready for review. Please take a look and let us know if you would like any changes — we are happy to talk through them.',
  },
  {
    id: 'seed-revision',
    title: 'Revision request',
    body: 'Thanks — we have noted your revision request for ticket {{ticket_id}}. We will work through your requested changes and update you shortly.',
  },
  {
    id: 'seed-guidance',
    title: GUIDANCE_TEMPLATE_TITLE,
    body: 'Thank you for contacting Gemini Nexus. We offer guidance, structuring, debugging and formatting support, and we do not complete finished work for submission as your own. We would be glad to help you understand, plan and improve your own work — please let us know if that would help.',
  },
  {
    id: 'seed-decline',
    title: 'Polite decline',
    body: 'Thank you for getting in touch about ticket {{ticket_id}}. We are not able to take this one on right now, but we appreciate you thinking of us and wish you well with your studies.',
  },
]

export type CannedVars = {
  clientCode?: string | null
  ticketId?: string | null
  price?: number | string | null
  deadline?: string | null
}

function formatPrice(value: CannedVars['price']): string {
  const amount = Number(value ?? 0)
  if (!Number.isFinite(amount) || amount <= 0) return 'to be confirmed'
  return amount.toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function fillCanned(body: string, vars: CannedVars): string {
  return body
    .replace(/\{\{\s*client_code\s*\}\}/gi, vars.clientCode || 'there')
    .replace(/\{\{\s*ticket_id\s*\}\}/gi, vars.ticketId || '')
    .replace(/\{\{\s*price\s*\}\}/gi, formatPrice(vars.price))
    .replace(/\{\{\s*deadline\s*\}\}/gi, vars.deadline || 'the agreed date')
}

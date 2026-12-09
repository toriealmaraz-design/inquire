import { db } from '@/lib/db'
import { ticketEvents } from '@/lib/db/schema'
import type { AppUser } from '@/lib/auth'
import { logError } from '@/lib/log'

export async function recordTicketEvent(input: {
  submissionId: number
  actor: Pick<AppUser, 'id' | 'name'> | null
  type: string
  fromValue?: string | number | null
  toValue?: string | number | null
  detail?: string | null
}): Promise<void> {
  try {
    await db.insert(ticketEvents).values({
      submissionId: input.submissionId,
      actorId: input.actor?.id ?? null,
      actorName: input.actor?.name?.slice(0, 255) ?? null,
      type: input.type.slice(0, 40),
      fromValue: input.fromValue == null ? null : String(input.fromValue).slice(0, 255),
      toValue: input.toValue == null ? null : String(input.toValue).slice(0, 255),
      detail: input.detail?.slice(0, 2000) ?? null,
    })
  } catch (error) {
    logError('Ticket event write failed:')
  }
}

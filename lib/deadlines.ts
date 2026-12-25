import { canonicalUrgency } from '@/components/intake/pricing'

/** Hours the delivery desk commits to for each public urgency option. */
const WINDOW_HOURS: Record<string, number> = {
  'Early booking, more than 72 hours': 96,
  Standard: 96,
  '48 hours': 48,
  'Priority, 24 hours': 24,
  'Emergency, under 6 hours': 6,
}

export function turnaroundHours(urgency: string | null | undefined): number {
  return WINDOW_HOURS[canonicalUrgency(urgency)] ?? 96
}

export function dueDateFrom(urgency: string | null | undefined, from: Date = new Date()): Date {
  return new Date(from.getTime() + turnaroundHours(urgency) * 3_600_000)
}

export function hoursUntil(date: Date | string | null | undefined): number | null {
  if (!date) return null
  const ts = date instanceof Date ? date.getTime() : Date.parse(date)
  if (!Number.isFinite(ts)) return null
  return (ts - Date.now()) / 3_600_000
}

export type AlertLevel = 'overdue' | 'critical' | 'warning' | 'ok'

export function alertLevel(hours: number | null): AlertLevel {
  if (hours === null) return 'ok'
  if (hours < 0) return 'overdue'
  if (hours <= 6) return 'critical'
  if (hours <= 24) return 'warning'
  return 'ok'
}

/**
 * Server-computed deadline labels (Group 3): an explicit UTC/GMT label plus
 * relative text ("in 5 h", "2 h overdue"), computed once on the server so
 * every client sees the same deadline wherever they are.
 */
export function formatDeadlineLabel(value: Date | string | null | undefined): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const label = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short',
    hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(date)
  return `${label} GMT`
}

export function formatDeadlineRelative(value: Date | string | null | undefined, now: Date = new Date()): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const diffMs = date.getTime() - now.getTime()
  const absMin = Math.abs(diffMs) / 60000
  const amount = absMin < 60
    ? `${Math.max(1, Math.round(absMin))} min`
    : absMin < 60 * 24
      ? `${Math.round(absMin / 60)} h`
      : `${Math.round(absMin / 1440)} d`
  return diffMs >= 0 ? `in ${amount}` : `${amount} overdue`
}

export function deadlineLabels(value: Date | string | null | undefined, now: Date = new Date()) {
  return { deadlineLabel: formatDeadlineLabel(value), deadlineRelative: formatDeadlineRelative(value, now) }
}

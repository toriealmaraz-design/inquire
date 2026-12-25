/**
 * Safe error logging for server and client code.
 *
 * Production logs may only carry a stable scope label plus a coarse error
 * code (Postgres SQLSTATE or HTTP status). Never log messages, stack traces,
 * SQL, request bodies, user ids, roles, emails or tokens — those routinely
 * end up in error objects and would leak internal detail into platform logs.
 */
export function logError(scope: string, error?: unknown): void {
  console.error(`[${scope}] failed${errorCode(error)}`)
}

function errorCode(error: unknown): string {
  const candidate = error as { code?: unknown; status?: unknown; statusCode?: unknown } | null | undefined
  const raw = candidate?.code ?? candidate?.status ?? candidate?.statusCode
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 100 && raw <= 599) return ` (${raw})`
  if (typeof raw === 'string' && /^[A-Z0-9_]{2,40}$/.test(raw)) return ` (${raw})`
  return ''
}

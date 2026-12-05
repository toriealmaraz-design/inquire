import { createHash } from 'node:crypto'
import { pool } from '@/lib/db'

export type RateLimitResult = {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
  /** False when the limiter could not reach the database (fail-open). */
  durable: boolean
}

function keyFor(key: string) {
  return createHash('sha256').update(key).digest('hex')
}

/**
 * Durable sliding-window counter shared by sign-in and exports. Entries are
 * keyed by a hash so email addresses and IPs are not stored in the clear.
 */
export async function clearRateLimit(key: string): Promise<void> {
  try {
    await pool.query('delete from auth_rate_limits where key = $1', [keyFor(key)])
  } catch (error) {
    console.error('Rate limit clear failed:', error)
  }
}

export async function consumeRateLimit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
  const hashed = keyFor(key)
  try {
    const result = await pool.query<{ attempts: number; window_start: Date }>(
      `insert into auth_rate_limits (key, attempts, window_start, updated_at)
       values ($1, 1, now(), now())
       on conflict (key) do update set
         attempts = case
           when auth_rate_limits.window_start <= now() - make_interval(secs => $2) then 1
           else auth_rate_limits.attempts + 1
         end,
         window_start = case
           when auth_rate_limits.window_start <= now() - make_interval(secs => $2) then now()
           else auth_rate_limits.window_start
         end,
         updated_at = now()
       returning attempts, window_start`,
      [hashed, windowSeconds],
    )
    const row = result.rows[0]
    if (!row) return { allowed: true, remaining: limit, retryAfterSeconds: 0, durable: true }
    const used = Number(row.attempts)
    const resetAt = new Date(row.window_start).getTime() + windowSeconds * 1000
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000))
    return {
      allowed: used <= limit,
      remaining: Math.max(0, limit - used),
      retryAfterSeconds: used > limit ? retryAfterSeconds : 0,
      durable: true,
    }
  } catch (error) {
    console.error('Rate limit check failed (allowing request):', error)
    return { allowed: true, remaining: 1, retryAfterSeconds: 0, durable: false }
  }
}

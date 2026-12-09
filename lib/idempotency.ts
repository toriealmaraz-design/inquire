import { createHash } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { idempotencyKeys } from '@/lib/db/schema'
import { clientIp } from '@/lib/audit'
import { getUser } from '@/lib/auth'
import { logError } from '@/lib/log'

/**
 * Server-side idempotency (Group 1, SQL §26).
 *
 * A write route wrapped with runIdempotent claims the client's
 * Idempotency-Key for 24 hours. A repeat with the same key and the same
 * request payload returns the stored response without re-running any side
 * effects; a repeat while the first attempt is still running gets a 409;
 * the same key with a different payload gets a 422. Failed (non-2xx)
 * attempts release the claim so the client can retry with the same key.
 * If the §26 table does not exist yet, the wrapped handler simply runs
 * uncached — database unique constraints remain the final guard.
 */

const TTL_MS = 24 * 60 * 60 * 1000
const KEY_RE = /^[A-Za-z0-9_-]{8,80}$/

export function idempotencyKeyFrom(request: Request): string | null {
  const key = request.headers.get('idempotency-key')?.trim() || ''
  return KEY_RE.test(key) ? key : null
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`
}

export function hashPayload(payload: unknown): string {
  return createHash('sha256').update(stableStringify(payload)).digest('hex')
}

function hashActor(raw: string) {
  return createHash('sha256').update(raw).digest('hex').slice(0, 32)
}

/** Admin writes key by signed-in user; public writes by hashed IP. */
export async function actorKeyFor(request: Request, admin = false): Promise<string> {
  if (admin) {
    try {
      const user = await getUser()
      if (user) return `user:${user.id}`
    } catch {}
  }
  return `anon:${hashActor(clientIp(request) || 'unknown')}`
}

type RunOptions = {
  scope: string
  actorKey: string
  payload: unknown
  execute: () => Promise<NextResponse>
}

export async function runIdempotent(request: Request, options: RunOptions): Promise<NextResponse> {
  const key = idempotencyKeyFrom(request)
  if (!key) return options.execute()
  return runClaim(request, key, options, 0)
}

async function runClaim(request: Request, key: string, options: RunOptions, attempt: number): Promise<NextResponse> {
  const requestHash = hashPayload(options.payload)
  const now = new Date()
  const expiresAt = new Date(now.getTime() + TTL_MS)
  const match = and(
    eq(idempotencyKeys.actorKey, options.actorKey),
    eq(idempotencyKeys.scope, options.scope),
    eq(idempotencyKeys.idempotencyKey, key),
  )

  let claimedId: number | null = null
  try {
    const [claimed] = await db
      .insert(idempotencyKeys)
      .values({
        actorKey: options.actorKey,
        scope: options.scope,
        idempotencyKey: key,
        requestHash,
        status: 'in_progress',
        expiresAt,
      })
      .onConflictDoNothing({ target: [idempotencyKeys.actorKey, idempotencyKeys.scope, idempotencyKeys.idempotencyKey] })
      .returning({ id: idempotencyKeys.id })
    claimedId = claimed?.id ?? null
  } catch (error) {
    // §26 not applied yet (or DB unavailable): run uncached rather than fail.
    logError('Idempotency claim failed; running uncached:')
    return options.execute()
  }

  if (claimedId == null && attempt === 0) {
    try {
      const [existing] = await db.select().from(idempotencyKeys).where(match).limit(1)
      if (existing) {
        if (existing.requestHash !== requestHash) {
          return NextResponse.json(
            { error: 'This form was already submitted with different details. Refresh the page and try again.' },
            { status: 422 },
          )
        }
        if (new Date(existing.expiresAt).getTime() <= Date.now()) {
          await db.delete(idempotencyKeys).where(eq(idempotencyKeys.id, existing.id)).catch(() => null)
          return runClaim(request, key, options, 1)
        }
        if (existing.status === 'completed' && existing.responseBody != null && existing.responseStatus) {
          return NextResponse.json(existing.responseBody, {
            status: existing.responseStatus,
            headers: { 'Idempotency-Replayed': 'true' },
          })
        }
        if (existing.status === 'in_progress') {
          return NextResponse.json(
            { error: 'That request is still being processed. Please wait a moment and try again.' },
            { status: 409 },
          )
        }
      }
    } catch (error) {
      logError('Idempotency lookup failed; running uncached:')
      return options.execute()
    }
  }

  const response = await options.execute()

  if (claimedId != null) {
    try {
      if (response.status < 400) {
        const text = await response.clone().text()
        let parsed: unknown = null
        try { parsed = JSON.parse(text) } catch { parsed = { text } }
        await db.update(idempotencyKeys)
          .set({ status: 'completed', responseStatus: response.status, responseBody: parsed, expiresAt })
          .where(eq(idempotencyKeys.id, claimedId))
      } else {
        await db.delete(idempotencyKeys).where(eq(idempotencyKeys.id, claimedId))
      }
    } catch (error) {
      logError('Idempotency store failed:')
    }
  }
  return response
}

/** Best-effort prune of expired claims (called from the daily cleanup). */
export async function pruneExpiredIdempotencyKeys(): Promise<number> {
  try {
    const result = await db.execute(sql`delete from public.idempotency_keys where expires_at < now() returning id`)
    return (result.rows as unknown[]).length
  } catch {
    return 0
  }
}

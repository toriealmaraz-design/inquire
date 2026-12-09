import { and, desc, eq, inArray, isNotNull, lt, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { deliverableFiles, submissions } from '@/lib/db/schema'
import { isR2Configured } from '@/lib/storage/r2'
import { loadOperationsConfig } from '@/lib/operations'
import { logError } from '@/lib/log'

/**
 * Storage health summary for the owner Setup checklist: bytes used vs the
 * plan allowance (Supabase free 1 GB / R2 free 10 GB by default, or the
 * owner-set storageLimitGb), deliverable totals, files due for deletion,
 * and the largest tickets by deliverable volume.
 */
export type StorageHealth = {
  mode: 'r2' | 'supabase'
  limitGb: number
  usedBytes: number
  deliverablesBytes: number
  pct: number | null
  level: 'ok' | 'warning' | 'critical' | 'unknown'
  dueCount: number
  largest: Array<{ ticketId: string; sizeBytes: number }>
  truncated: boolean
}

const GB = 1024 * 1024 * 1024
const LIVE_STATUSES = ['draft', 'submitted', 'approved', 'superseded']

async function usedBytesR2(): Promise<{ bytes: number; truncated: boolean }> {
  const { ListObjectsV2Command } = await import('@aws-sdk/client-s3')
  const { S3Client } = await import('@aws-sdk/client-s3')
  const accountId = process.env.R2_ACCOUNT_ID?.trim()
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  })
  const bucket = process.env.R2_BUCKET!
  let bytes = 0
  let scanned = 0
  let truncated = false
  for (const prefix of ['uploads/', 'deliverables/', 'site-assets/']) {
    let token: string | undefined
    do {
      const page = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, MaxKeys: 1000, ContinuationToken: token }))
      for (const obj of page.Contents ?? []) {
        bytes += Number(obj.Size || 0)
        scanned++
      }
      if (scanned >= 5000 && page.IsTruncated) { truncated = true; break }
      token = page.IsTruncated ? page.NextContinuationToken : undefined
    } while (token)
    if (truncated) break
  }
  return { bytes, truncated }
}

async function usedBytesSupabase(): Promise<number> {
  const result = await db.execute(sql`
    select coalesce(sum((metadata->>'size')::bigint), 0) as total
    from storage.objects
    where bucket_id in ('uploads', 'site-assets', 'deliverables')`)
  return Number((result.rows[0] as { total?: number } | undefined)?.total ?? 0)
}

export async function getStorageHealth(): Promise<StorageHealth> {
  const ops = await loadOperationsConfig()
  const mode = isR2Configured() ? 'r2' : 'supabase'
  const limitGb = ops.storageLimitGb > 0 ? ops.storageLimitGb : mode === 'r2' ? 10 : 1

  let usedBytes = 0
  let truncated = false
  try {
    if (mode === 'r2') {
      const r = await usedBytesR2()
      usedBytes = r.bytes
      truncated = r.truncated
    } else {
      usedBytes = await usedBytesSupabase()
    }
  } catch (error) {
    logError('Storage usage probe failed:')
    return { mode, limitGb, usedBytes: 0, deliverablesBytes: 0, pct: null, level: 'unknown', dueCount: 0, largest: [], truncated }
  }

  let deliverablesBytes = 0
  let dueCount = 0
  let largest: StorageHealth['largest'] = []
  try {
    const now = new Date()
    const dueSoon = new Date(now.getTime() + 7 * 86_400_000)
    const [sumRows, dueRows, bigRows] = await Promise.all([
      db.select({ total: sql<number>`coalesce(sum(${deliverableFiles.sizeBytes}),0)` })
        .from(deliverableFiles).where(inArray(deliverableFiles.status, LIVE_STATUSES)),
      db.select({ n: sql<number>`count(*)::int` }).from(deliverableFiles)
        .where(and(inArray(deliverableFiles.status, LIVE_STATUSES), isNotNull(deliverableFiles.deleteAfter), lt(deliverableFiles.deleteAfter, dueSoon))),
      db.select({ ticketId: submissions.ticketId, size: sql<number>`coalesce(sum(${deliverableFiles.sizeBytes}),0)` })
        .from(deliverableFiles).innerJoin(submissions, eq(deliverableFiles.submissionId, submissions.id)).where(inArray(deliverableFiles.status, LIVE_STATUSES))
        .groupBy(submissions.ticketId).orderBy(desc(sql`sum(${deliverableFiles.sizeBytes})`)).limit(5),
    ])
    deliverablesBytes = Number(sumRows[0]?.total ?? 0)
    dueCount = Number(dueRows[0]?.n ?? 0)
    largest = bigRows.map((r) => ({ ticketId: r.ticketId, sizeBytes: Number(r.size || 0) }))
  } catch (error) {
    logError('Deliverables health probe failed (SQL §24 applied?):')
  }

  const pct = limitGb > 0 ? Math.round((usedBytes / (limitGb * GB)) * 1000) / 10 : null
  const level = pct == null ? 'unknown' : pct >= 90 ? 'critical' : pct >= 70 ? 'warning' : 'ok'
  return { mode, limitGb, usedBytes, deliverablesBytes, pct, level, dueCount, largest, truncated }
}


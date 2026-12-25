import { and, eq, inArray, lt } from 'drizzle-orm'
import { db } from '@/lib/db'
import { deliverableFiles } from '@/lib/db/schema'
import { deleteStoredObjects, isR2Configured, isValidStorageKey } from '@/lib/storage/r2'
import { logError } from '@/lib/log'

/**
 * Deliverable retention (shared by the weekly cleanup cron and the owner
 * "Delete expired now" action):
 *  - rows past delete_after are removed from storage and marked expired
 *    (the row stays as the text manifest: name, size, checksum);
 *  - draft uploads never submitted within 24h are abandoned: object
 *    deleted, row marked deleted.
 */

export async function deleteDeliverableKeys(keys: string[]): Promise<{ deleted: number; failed: number }> {
  const valid = keys.filter(isValidStorageKey)
  if (!valid.length) return { deleted: 0, failed: 0 }
  try {
    if (isR2Configured()) {
      await deleteStoredObjects(valid)
      return { deleted: valid.length, failed: 0 }
    }
    const { createClient } = await import('@supabase/supabase-js')
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    const client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      serviceKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    )
    const groups = new Map<string, string[]>()
    for (const key of valid) {
      const [bucket, ...rest] = key.split('/')
      groups.set(bucket, [...(groups.get(bucket) || []), rest.join('/')])
    }
    let deleted = 0
    for (const [bucket, paths] of groups) {
      const { data, error } = await client.storage.from(bucket).remove(paths)
      if (error) throw error
      deleted += data?.length || 0
    }
    return { deleted, failed: valid.length - deleted }
  } catch (error) {
    logError('Deliverable object deletion failed:')
    return { deleted: 0, failed: valid.length }
  }
}

export async function runDeliverableCleanup(now = new Date()): Promise<{ expired: number; abandoned: number; failed: number }> {
  let failed = 0

  const due = await db.select({ id: deliverableFiles.id, storageKey: deliverableFiles.storageKey, kind: deliverableFiles.kind })
    .from(deliverableFiles)
    .where(and(
      inArray(deliverableFiles.status, ['draft', 'submitted', 'approved', 'superseded']),
      lt(deliverableFiles.deleteAfter, now),
    ))
    .limit(500)
  if (due.length) {
    const result = await deleteDeliverableKeys(due.filter((r) => r.kind === 'file' && r.storageKey).map((r) => r.storageKey!))
    failed += result.failed
    await db.update(deliverableFiles)
      .set({ status: 'expired', storageKey: null, updatedAt: now })
      .where(inArray(deliverableFiles.id, due.map((r) => r.id)))
  }

  const abandonedSince = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const abandoned = await db.select({ id: deliverableFiles.id, storageKey: deliverableFiles.storageKey, kind: deliverableFiles.kind })
    .from(deliverableFiles)
    .where(and(eq(deliverableFiles.status, 'draft'), lt(deliverableFiles.createdAt, abandonedSince)))
    .limit(500)
  if (abandoned.length) {
    const result = await deleteDeliverableKeys(abandoned.filter((r) => r.kind === 'file' && r.storageKey).map((r) => r.storageKey!))
    failed += result.failed
    await db.update(deliverableFiles)
      .set({ status: 'deleted', storageKey: null, updatedAt: now })
      .where(inArray(deliverableFiles.id, abandoned.map((r) => r.id)))
  }

  return { expired: due.length, abandoned: abandoned.length, failed }
}


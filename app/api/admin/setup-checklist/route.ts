import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { createClient } from '@/lib/supabase/server'
import { emailConfigured } from '@/lib/email'
import { loadNotificationConfig } from '@/lib/notification-config'
import { EXPECTED_COLUMNS } from '@/lib/schema-expected'
import { getStorageHealth } from '@/lib/storage/health'
import { ROUTABLE_POOL_IDS, envKeysFor } from '@/lib/ai/key-pool'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Check = { id: string; label: string; ok: boolean | null; detail?: string }

/** Owner-only setup checklist. Booleans/dates only — never secret values. */
export async function GET() {
  const allowed = await guard('export_users')
  if (!allowed.ok) return allowed.response

  const checks: Check[] = []

  try {
    const [tables, columns, rls] = await Promise.all([
      pool.query<{ table_name: string }>(`select table_name from information_schema.tables where table_schema = 'public'`),
      pool.query<{ key: string }>(`select table_name || '.' || column_name as key from information_schema.columns where table_schema = 'public'`),
      pool.query<{ total: number; enabled: number }>(`select count(*)::int as total, count(*) filter (where rowsecurity)::int as enabled from pg_tables where schemaname = 'public'`),
    ])
    const tableSet = new Set(tables.rows.map((r) => r.table_name))
    const columnSet = new Set(columns.rows.map((r) => r.key))
    const hasTables = (...names: string[]) => names.every((n) => tableSet.has(n))
    const hasCols = (...names: string[]) => names.every((n) => columnSet.has(n))

    checks.push(
      { id: 'sql12', label: '§12 Operations tables (audit, tickets timeline, payments)', ok: hasTables('audit_logs', 'auth_rate_limits', 'ticket_notes', 'ticket_events', 'payments', 'saved_filters') && hasCols('submissions.due_at', 'settings.pricing_config') },
      { id: 'sql13', label: '§13 Row-level security on all public tables', ok: Number(rls.rows[0]?.total || 0) > 0 && Number(rls.rows[0]?.enabled || 0) === Number(rls.rows[0]?.total || 0), detail: `${rls.rows[0]?.enabled ?? 0}/${rls.rows[0]?.total ?? 0} tables` },
      { id: 'sql14', label: '§14 Source tracking columns', ok: hasCols('submissions.source', 'submissions.campaign') },
      { id: 'sql15', label: '§15 Integrity flag, canned replies, operations config', ok: hasTables('canned_replies') && hasCols('submissions.integrity_flag', 'settings.operations_config') },
      { id: 'sql16', label: '§16 Refund columns', ok: hasCols('submissions.refund_status', 'submissions.refund_amount_ghs') },
      { id: 'sql17', label: '§17 Consent log + ratings table', ok: hasTables('ticket_ratings') && hasCols('submissions.consent_at') },
      { id: 'sql18', label: '§18 Agent tables (runs, suggestions, digests, key slots)', ok: hasTables('agent_runs', 'agent_suggestions', 'morning_digests', 'ai_key_slots') && hasCols('settings.agent_config') },
      { id: 'sql19', label: '§19 Participation modes + locked payout details', ok: hasTables('payout_details', 'referral_clicks') && hasCols('users.referrer_status', 'users.worker_status') },
      { id: 'sql20', label: '§20 Manual + copilot feedback tables', ok: hasTables('manual_feedback', 'copilot_feedback') },
      { id: 'sql22', label: '§22 Role architecture tables', ok: hasTables('capabilities', 'roles', 'role_capabilities', 'user_role_assignments', 'permission_grants', 'policy_versions') },
      { id: 'sql23', label: '§23 Promotion engine tables', ok: hasTables('promotion_rules', 'promotion_snapshots', 'promotion_cases') },
    )
  } catch (error) {
    logError('Setup checklist DB probe failed:')
    checks.push({ id: 'sql', label: 'Database schema probes', ok: null, detail: 'Database unreachable from the server' })
  }

  try {
    const health = await getStorageHealth()
    checks.push({
      id: 'storage-health',
      label: 'Storage health',
      ok: health.level === 'critical' ? false : health.level === 'unknown' ? null : true,
      detail: health.pct == null
        ? `${health.mode} mode — usage unavailable`
        : `${health.pct}% of ${health.limitGb} GB (${health.mode}) · ${health.dueCount} file(s) due for deletion`,
    })
  } catch (error) {
    logError('Storage health probe failed:')
    checks.push({ id: 'storage-health', label: 'Storage health', ok: null, detail: 'Could not measure storage usage' })
  }

  try {
    const cols = await pool.query<{ key: string }>(
      `select table_name || '.' || column_name as key from information_schema.columns
       where table_schema = 'public' and table_name = any($1::text[])`,
      [Object.keys(EXPECTED_COLUMNS)],
    )
    const present = new Set(cols.rows.map((r) => r.key))
    const missing: string[] = []
    for (const [table, columns] of Object.entries(EXPECTED_COLUMNS)) {
      for (const col of columns) if (!present.has(`${table}.${col}`)) missing.push(`${table}.${col}`)
    }
    checks.push({
      id: 'schema-health',
      label: 'Schema health (all expected core columns present)',
      ok: missing.length === 0,
      detail: missing.length ? `${missing.length} missing: ${missing.slice(0, 6).join(', ')}${missing.length > 6 ? '…' : ''} — run SQL §21` : 'All expected columns present',
    })
  } catch {
    checks.push({ id: 'schema-health', label: 'Schema health (all expected core columns present)', ok: null, detail: 'Database unreachable' })
  }

  try {
    const mig = await pool.query<{ n: number }>(`select count(*)::int as n from schema_migrations`)
    const recorded = Number(mig.rows[0]?.n || 0)
    checks.push({ id: 'migrations', label: 'Schema migrations recorded (§21 ledger)', ok: recorded >= 10, detail: `${recorded} section(s) recorded` })
  } catch {
    checks.push({ id: 'migrations', label: 'Schema migrations recorded (§21 ledger)', ok: false, detail: 'schema_migrations table missing — run SQL §21' })
  }

  let mfaOk: boolean | null = null
  try {
    const supabase = await createClient()
    const { data } = await supabase.auth.mfa.listFactors()
    const verified = (data?.all || []).filter((f) => f.status === 'verified')
    mfaOk = verified.length > 0
  } catch {}
  checks.push({ id: 'mfa', label: 'MFA (verified factor) on your owner account', ok: mfaOk })

  const backupAt = process.env.SUPABASE_LAST_BACKUP_AT || null
  checks.push({ id: 'backup', label: 'Last provider backup date recorded', ok: !!backupAt, detail: backupAt || 'Set SUPABASE_LAST_BACKUP_AT in Vercel env' })

  checks.push(
    { id: 'cron-secret', label: 'CRON_SECRET configured (cron auth)', ok: !!process.env.CRON_SECRET },
    { id: 'cron-jobs', label: 'Cron jobs defined (cleanup weekly, deadline alerts + digest daily 07:30)', ok: true, detail: '3 jobs in vercel.json' },
  )

  try {
    const notify = await loadNotificationConfig()
    checks.push(
      { id: 'notify-email', label: 'Email notifications enabled with recipients', ok: notify.email && !!notify.recipients, detail: notify.email ? (notify.recipients ? 'On' : 'Recipients missing') : 'Off' },
    )
  } catch {
    checks.push({ id: 'notify-email', label: 'Email notifications configured', ok: null })
  }

  checks.push({ id: 'smtp', label: 'SMTP email configured (password resets, digests)', ok: emailConfigured() })

  const vapidPublic = (process.env.VAPID_PUBLIC_KEY || '').trim()
  const vapidPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim()
  checks.push({ id: 'push', label: 'Web Push (VAPID) keys configured', ok: !!(vapidPublic && vapidPrivate) })

  const aiKey = ROUTABLE_POOL_IDS.some((provider) => envKeysFor(provider).length > 0)
  checks.push({ id: 'ai-key', label: 'AI provider keys configured (env)', ok: aiKey })

  return NextResponse.json({ checks })
}

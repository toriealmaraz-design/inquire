'use client'

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Loader2, RotateCcw, ShieldAlert, Trash2, X } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState, dangerButton, formatDate, input, label, panel, primaryButton, secondaryButton } from '@/components/admin/ui'

type RoleRow = { key: string; label: string; track: string; rank: number; systemFlag: boolean; description: string | null; activeFlag: boolean; defaultLanding: string; homeCards: string[] }
type CapRow = { key: string; label: string; description: string | null; risk: string; protectedFlag: boolean }
type GrantRow = { roleKey: string; capabilityKey: string; scope: string }
type AssignmentRow = { id: number; userId: number; userName: string; roleKey: string; roleLabel: string; source: string; status: string }
type TempGrantRow = { id: number; userId: number; capabilityKey: string; scope: string; reason: string; expiresAt: string }
type VersionRow = { id: number; reason: string; createdAt: string; creatorName: string | null }
type UserRow = { id: number; name: string; email: string; role: string | null; status: string }
type EditorData = { roles: RoleRow[]; capabilities: CapRow[]; grants: GrantRow[]; assignments: AssignmentRow[]; temporaryGrants: TempGrantRow[]; versions: VersionRow[]; users: UserRow[] }

const SCOPES = ['', 'own', 'assigned', 'lane', 'team', 'all', 'deny']
const TRACKS = ['staff', 'work', 'community']
const RISK_TONE: Record<string, string> = {
  low: 'border-white/15 bg-white/[0.04] text-slate-300',
  medium: 'border-cyan-300/30 bg-cyan-300/10 text-cyan-200',
  high: 'border-amber-300/30 bg-amber-300/10 text-amber-200',
  critical: 'border-rose-300/30 bg-rose-300/10 text-rose-200',
}

export function RolesPanel() {
  const [data, setData] = useState<EditorData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [scopes, setScopes] = useState<Record<string, string>>({})
  const [selectedRole, setSelectedRole] = useState('')
  const [meta, setMeta] = useState({ label: '', description: '', defaultLanding: 'Overview', activeFlag: true })
  const [newRole, setNewRole] = useState({ key: '', label: '', track: 'staff', rank: '30', activeFlag: false })
  const [assignForm, setAssignForm] = useState({ userId: '', roleKey: '' })
  const [grantForm, setGrantForm] = useState({ userId: '', capability: '', scope: 'own', days: '7', reason: '' })

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/admin/roles')
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Could not load roles.')
      setData(body)
      const next: Record<string, string> = {}
      for (const g of body.grants as GrantRow[]) next[`${g.roleKey}:${g.capabilityKey}`] = g.scope
      setScopes(next)
      setSelectedRole((cur) => cur || (body.roles as RoleRow[]).find((r) => r.key === 'admin')?.key || (body.roles as RoleRow[])[0]?.key || '')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load roles.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const currentRole = useMemo(() => data?.roles.find((r) => r.key === selectedRole) || null, [data, selectedRole])
  useEffect(() => {
    if (currentRole) setMeta({ label: currentRole.label, description: currentRole.description || '', defaultLanding: currentRole.defaultLanding, activeFlag: currentRole.activeFlag })
  }, [currentRole])

  const call = async (path: string, method: string, payload?: unknown) => {
    const res = await fetch(path, {
      method,
      headers: payload ? { 'Content-Type': 'application/json' } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || 'Request failed.')
    return body
  }

  const run = async (near: () => Promise<void>, okMessage: string) => {
    setBusy(true)
    setNotice('')
    try {
      await near()
      setNotice(okMessage)
      await load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  const setGrant = async (roleKey: string, capability: string, scope: string) => {
    if (!data) return
    const key = `${roleKey}:${capability}`
    const previous = scopes[key] || ''
    setScopes((cur) => ({ ...cur, [key]: scope }))
    await run(async () => {
      try {
        await call('/api/admin/roles/grants', 'PUT', { roleKey, capability, scope: scope || null })
      } catch (caught) {
        setScopes((cur) => ({ ...cur, [key]: previous }))
        throw caught
      }
    }, scope ? 'Grant updated. A policy version was recorded.' : 'Grant removed. A policy version was recorded.')
  }

  const saveMeta = () => run(async () => {
    await call(`/api/admin/roles/${selectedRole}`, 'PATCH', meta)
  }, 'Role saved.')

  const createRole = () => run(async () => {
    await call('/api/admin/roles', 'POST', { ...newRole, rank: Number(newRole.rank) })
    setNewRole({ key: '', label: '', track: 'staff', rank: '30', activeFlag: false })
  }, 'Role created.')

  const addAssignment = () => run(async () => {
    await call('/api/admin/roles/assignments', 'POST', { userId: Number(assignForm.userId), roleKey: assignForm.roleKey })
  }, 'Role assigned.')

  const removeAssignment = (row: AssignmentRow) => {
    if (!window.confirm(`Remove the ${row.roleLabel} assignment from ${row.userName}? Their access changes immediately when the role engine is on.`)) return
    void run(async () => { await call('/api/admin/roles/assignments', 'DELETE', { assignmentId: row.id }) }, 'Assignment removed.')
  }

  const addTempGrant = () => run(async () => {
    await call('/api/admin/roles/user-grants', 'POST', {
      userId: Number(grantForm.userId), capability: grantForm.capability,
      scope: grantForm.scope, days: Number(grantForm.days), reason: grantForm.reason,
    })
    setGrantForm((cur) => ({ ...cur, reason: '' }))
  }, 'Temporary grant created.')

  const revokeGrant = (row: TempGrantRow) => run(async () => {
    await call('/api/admin/roles/user-grants', 'DELETE', { grantId: row.id })
  }, 'Temporary grant revoked.')

  const rollback = (version: VersionRow) => {
    if (!window.confirm(`Restore roles and grants from policy version ${version.id} (“${version.reason}”)? Current grants are replaced. A new version records the rollback.`)) return
    void run(async () => { await call('/api/admin/roles/rollback', 'POST', { versionId: version.id }) }, 'Rolled back.')
  }

  if (loading) return <LoadingState label="Loading roles…" />
  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) return null

  const capsByGroup = new Map<string, CapRow[]>()
  for (const cap of data.capabilities) {
    const group = cap.key.split('.')[0]
    if (!capsByGroup.has(group)) capsByGroup.set(group, [])
    capsByGroup.get(group)!.push(cap)
  }
  const userNameOf = (id: number) => data.users.find((u) => u.id === id)?.name || `User ${id}`

  return (
    <div className="mt-6 flex flex-col gap-4">
      <section className={`${panel} p-5`} aria-label="Role editor">
        <h3 className="flex items-center gap-2 text-base font-bold text-white"><ShieldAlert className="size-4 text-cyan-300" /> Roles &amp; permissions (owner only)</h3>
        <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-400">
          Changes are validated server-side (critical capabilities stay Owner-only, community roles never receive contact/money/export access) and recorded as policy versions. Critical changes require two-factor verification. The engine toggle in Workflow settings decides whether these assignments drive access.
        </p>
        {notice && <p role="status" className="mt-3 rounded-xl border border-cyan-300/20 bg-cyan-300/5 px-3 py-2 text-xs leading-5 text-cyan-100">{notice}</p>}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left">
            <caption className="sr-only">Capability grants by role. Choose a scope per cell; blank removes the grant.</caption>
            <thead>
              <tr className="border-b border-white/10">
                <th scope="col" className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">Capability</th>
                {data.roles.map((r) => (
                  <th key={r.key} scope="col" className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    {r.label}{r.activeFlag ? '' : ' (off)'}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...capsByGroup.entries()].map(([group, caps]) => (
                <Fragment key={group}>
                  <tr className="border-b border-white/[.06]">
                    <td colSpan={data.roles.length + 1} className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-cyan-300">{group}</td>
                  </tr>
                  {caps.map((cap) => (
                    <tr key={cap.key} className="border-b border-white/[.06]">
                      <th scope="row" className="px-3 py-1.5 text-left">
                        <span className="block text-xs font-medium text-slate-200">{cap.label}</span>
                        <span className="block text-[10px] text-slate-500">{cap.key}</span>
                      </th>
                      {data.roles.map((r) => {
                        const cellKey = `${r.key}:${cap.key}`
                        return (
                          <td key={cellKey} className="px-1 py-1 text-center">
                            <select
                              aria-label={`${cap.label} for ${r.label}`}
                              value={scopes[cellKey] || ''}
                              disabled={busy}
                              onChange={(e) => void setGrant(r.key, cap.key, e.target.value)}
                              className="h-11 w-full min-w-20 rounded-lg border border-white/10 bg-white/5 px-1 text-[11px] text-slate-200 outline-none focus:border-cyan-500/50"
                            >
                              {SCOPES.map((s) => <option key={s || 'none'} value={s} className="bg-slate-900">{s || '—'}</option>)}
                            </select>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          Risk: {Object.keys(RISK_TONE).map((r) => <span key={r} className={`mr-1 inline-block rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${RISK_TONE[r]}`}>{r}</span>)}
        </p>
      </section>

      <section className={`${panel} p-5`} aria-label="Edit role details">
        <h3 className="text-base font-bold text-white">Role details &amp; new roles</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label>
            <span className={label}>Role</span>
            <select value={selectedRole} onChange={(e) => setSelectedRole(e.target.value)} className={`${input} mt-1`}>
              {data.roles.map((r) => <option key={r.key} value={r.key} className="bg-slate-900">{r.label} ({r.key}) — rank {r.rank}</option>)}
            </select>
          </label>
          <label>
            <span className={label}>Label</span>
            <input value={meta.label} onChange={(e) => setMeta((cur) => ({ ...cur, label: e.target.value }))} className={`${input} mt-1`} />
          </label>
          <label className="sm:col-span-2">
            <span className={label}>Description</span>
            <input value={meta.description} onChange={(e) => setMeta((cur) => ({ ...cur, description: e.target.value }))} className={`${input} mt-1`} />
          </label>
          <label>
            <span className={label}>Default landing</span>
            <input value={meta.defaultLanding} onChange={(e) => setMeta((cur) => ({ ...cur, defaultLanding: e.target.value }))} className={`${input} mt-1`} />
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm text-slate-200">
            <input type="checkbox" checked={meta.activeFlag} onChange={(e) => setMeta((cur) => ({ ...cur, activeFlag: e.target.checked }))} className="size-4 accent-cyan-400" />
            Role active
          </label>
        </div>
        <button type="button" disabled={busy || !selectedRole} onClick={saveMeta} className={`${primaryButton} mt-3`}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Save role details
        </button>

        <div className="mt-5 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-5">
          <label>
            <span className={label}>New role key</span>
            <input value={newRole.key} onChange={(e) => setNewRole((cur) => ({ ...cur, key: e.target.value }))} placeholder="e.g. triage_lead" className={`${input} mt-1`} />
          </label>
          <label>
            <span className={label}>Label</span>
            <input value={newRole.label} onChange={(e) => setNewRole((cur) => ({ ...cur, label: e.target.value }))} className={`${input} mt-1`} />
          </label>
          <label>
            <span className={label}>Track</span>
            <select value={newRole.track} onChange={(e) => setNewRole((cur) => ({ ...cur, track: e.target.value }))} className={`${input} mt-1`}>
              {TRACKS.map((t) => <option key={t} value={t} className="bg-slate-900">{t}</option>)}
            </select>
          </label>
          <label>
            <span className={label}>Rank (0–100)</span>
            <input type="number" min={0} max={100} value={newRole.rank} onChange={(e) => setNewRole((cur) => ({ ...cur, rank: e.target.value }))} className={`${input} mt-1`} />
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 px-1 text-sm text-slate-200">
            <input type="checkbox" checked={newRole.activeFlag} onChange={(e) => setNewRole((cur) => ({ ...cur, activeFlag: e.target.checked }))} className="size-4 accent-cyan-400" />
            Start active
          </label>
        </div>
        <button type="button" disabled={busy || !newRole.key.trim() || !newRole.label.trim()} onClick={createRole} className={`${secondaryButton} mt-3`}>
          <Check className="size-4" /> Create role (starts with no grants)
        </button>
      </section>

      <section className={`${panel} p-5`} aria-label="Role assignments">
        <h3 className="text-base font-bold text-white">Assignments</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <label>
            <span className={label}>User</span>
            <select value={assignForm.userId} onChange={(e) => setAssignForm((cur) => ({ ...cur, userId: e.target.value }))} className={`${input} mt-1`}>
              <option value="" className="bg-slate-900">Choose a user</option>
              {data.users.map((u) => <option key={u.id} value={u.id} className="bg-slate-900">{u.name} — {u.email}</option>)}
            </select>
          </label>
          <label>
            <span className={label}>Role</span>
            <select value={assignForm.roleKey} onChange={(e) => setAssignForm((cur) => ({ ...cur, roleKey: e.target.value }))} className={`${input} mt-1`}>
              <option value="" className="bg-slate-900">Choose a role</option>
              {data.roles.filter((r) => r.activeFlag).map((r) => <option key={r.key} value={r.key} className="bg-slate-900">{r.label} — rank {r.rank}</option>)}
            </select>
          </label>
          <div className="flex items-end">
            <button type="button" disabled={busy || !assignForm.userId || !assignForm.roleKey} onClick={addAssignment} className={primaryButton}><Check className="size-4" /> Assign role</button>
          </div>
        </div>
        {data.assignments.length === 0 ? (
          <EmptyState title="No assignments yet" hint="Run SQL §22 to backfill assignments from current roles." />
        ) : (
          <ul className="mt-3 divide-y divide-white/[.06]">
            {data.assignments.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="text-sm font-medium text-slate-100">{row.userName}</span>
                <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-bold text-slate-300">{row.roleLabel}</span>
                <span className="text-[11px] text-slate-500">{row.source} · {row.status}</span>
                <button type="button" disabled={busy} onClick={() => removeAssignment(row)} aria-label={`Remove ${row.roleLabel} from ${row.userName}`} className={`${dangerButton} ml-auto !min-h-11`}>
                  <X className="size-4" /> Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${panel} p-5`} aria-label="Temporary grants">
        <h3 className="text-base font-bold text-white">Temporary grants</h3>
        <p className="mt-1 text-xs leading-5 text-slate-400">Time-boxed, reason required, high/critical capabilities refused. The resolver re-checks the ceiling on every request.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <label>
            <span className={label}>User</span>
            <select value={grantForm.userId} onChange={(e) => setGrantForm((cur) => ({ ...cur, userId: e.target.value }))} className={`${input} mt-1`}>
              <option value="" className="bg-slate-900">Choose a user</option>
              {data.users.map((u) => <option key={u.id} value={u.id} className="bg-slate-900">{u.name}</option>)}
            </select>
          </label>
          <label>
            <span className={label}>Capability</span>
            <select value={grantForm.capability} onChange={(e) => setGrantForm((cur) => ({ ...cur, capability: e.target.value }))} className={`${input} mt-1`}>
              <option value="" className="bg-slate-900">Choose capability</option>
              {data.capabilities.filter((c) => c.risk === 'low' || c.risk === 'medium').map((c) => <option key={c.key} value={c.key} className="bg-slate-900">{c.label} ({c.risk})</option>)}
            </select>
          </label>
          <label>
            <span className={label}>Scope</span>
            <select value={grantForm.scope} onChange={(e) => setGrantForm((cur) => ({ ...cur, scope: e.target.value }))} className={`${input} mt-1`}>
              {['own', 'assigned', 'lane', 'team', 'all'].map((s) => <option key={s} value={s} className="bg-slate-900">{s}</option>)}
            </select>
          </label>
          <label>
            <span className={label}>Days (1–90)</span>
            <input type="number" min={1} max={90} value={grantForm.days} onChange={(e) => setGrantForm((cur) => ({ ...cur, days: e.target.value }))} className={`${input} mt-1`} />
          </label>
          <label className="lg:col-span-2">
            <span className={label}>Reason</span>
            <input value={grantForm.reason} onChange={(e) => setGrantForm((cur) => ({ ...cur, reason: e.target.value }))} placeholder="Why is this needed?" className={`${input} mt-1`} />
          </label>
        </div>
        <button type="button" disabled={busy || !grantForm.userId || !grantForm.capability || grantForm.reason.trim().length < 3} onClick={addTempGrant} className={`${primaryButton} mt-3`}>
          <Check className="size-4" /> Create temporary grant
        </button>
        {data.temporaryGrants.length > 0 && (
          <ul className="mt-3 divide-y divide-white/[.06]">
            {data.temporaryGrants.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="text-sm font-medium text-slate-100">{userNameOf(row.userId)}</span>
                <span className="text-xs text-slate-300">{row.capabilityKey} · {row.scope}</span>
                <span className="text-[11px] text-slate-500">until {formatDate(row.expiresAt)} — {row.reason}</span>
                <button type="button" disabled={busy} onClick={() => revokeGrant(row)} aria-label="Revoke temporary grant" className={`${dangerButton} ml-auto !min-h-11`}>
                  <Trash2 className="size-4" /> Revoke
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${panel} p-5`} aria-label="Policy versions">
        <h3 className="text-base font-bold text-white">Policy versions</h3>
        <p className="mt-1 text-xs leading-5 text-slate-400">Every role/grant change records a full snapshot here. Rolling back restores roles and grants (assignments are untouched) and records a new version.</p>
        {data.versions.length === 0 ? (
          <EmptyState title="No versions yet" hint="The first change you make here records version one." />
        ) : (
          <ul className="mt-3 divide-y divide-white/[.06]">
            {data.versions.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="font-mono text-xs font-bold text-cyan-200">#{v.id}</span>
                <span className="text-sm text-slate-100">{v.reason}</span>
                <span className="text-[11px] text-slate-500">{formatDate(v.createdAt)}{v.creatorName ? ` · ${v.creatorName}` : ''}</span>
                <button type="button" disabled={busy} onClick={() => rollback(v)} className={`${secondaryButton} ml-auto !min-h-11`}>
                  <RotateCcw className="size-4" /> Roll back
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

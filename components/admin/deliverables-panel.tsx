'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { prepareImageFile } from '@/lib/image-prep'
import { Check, Download, Eye, FileText, Link2, Loader2, Send, Trash2, Upload, X } from 'lucide-react'
import { QaChecklist } from '@/components/admin/qa-checklist'
import { formatDate, input, label, primaryButton, secondaryButton } from '@/components/admin/ui'

type DeliverableRow = {
  id: number
  kind: 'file' | 'external_link'
  originalName: string
  sizeBytes: number
  contentType: string | null
  checksumSha256: string | null
  checksumNote: string | null
  versionRound: number
  status: string
  deleteAfter: string | null
  externalUrl: string | null
  linkVerifiedAt: string | null
  uploadedBy: number | null
  createdAt: string
}

type UploadEntry = {
  key: string
  file: File
  progress: number
  phase: 'hashing' | 'uploading' | 'verifying' | 'done' | 'error'
  error?: string
  removable: boolean
}

type Props = {
  ticketId: number
  ticketRef: string
  status: string | null
  assignedTo: number | null
  submittedBy: number | null
  reviewNote: string | null
  reviewRound: number
  qaChecklist?: unknown
  qaSignedOffAt?: string | null
  handoffNote?: string | null
  currentUserId: number | null
  canManage: boolean
  onChanged: () => void
}

const UPLOADABLE = ['Assigned', 'In Progress', 'Revision', 'Changes Requested']
const STATUS_TONE: Record<string, string> = {
  draft: 'border-white/15 bg-white/[0.04] text-slate-300',
  submitted: 'border-amber-300/30 bg-amber-300/10 text-amber-200',
  approved: 'border-emerald-300/30 bg-emerald-300/10 text-emerald-200',
  superseded: 'border-white/15 bg-white/[0.04] text-slate-500',
  expired: 'border-white/15 bg-white/[0.04] text-slate-500',
  rejected: 'border-rose-300/30 bg-rose-300/10 text-rose-200',
}

function formatSize(bytes: number): string {
  if (!bytes) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

async function sha256Hex(file: File): Promise<string | null> {
  try {
    const buf = await file.arrayBuffer()
    const digest = await crypto.subtle.digest('SHA-256', buf)
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  } catch {
    return null
  }
}

function xhrUpload(url: string, method: string, file: File, headers: Record<string, string>, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(method, url)
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v)
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)) }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status}).`)))
    xhr.onerror = () => reject(new Error('Upload interrupted — check your connection and retry.'))
    xhr.send(file)
  })
}

export function DeliverablesPanel(props: Props) {
  const { ticketId, ticketRef, status, assignedTo, submittedBy, reviewNote, reviewRound, currentUserId, canManage, onChanged } = props
  const [files, setFiles] = useState<DeliverableRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [entries, setEntries] = useState<UploadEntry[]>([])
  const [dragOver, setDragOver] = useState(false)
  const [extForm, setExtForm] = useState({ url: '', name: '', checksumNote: '' })
  const [changeNote, setChangeNote] = useState('')
  const [preview, setPreview] = useState<{ name: string; url: string; kind: string } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const isAssignedSpecialist = currentUserId != null && assignedTo === currentUserId && !canManage
  const canUpload = (isAssignedSpecialist || canManage) && UPLOADABLE.includes(status || '')
  const canSubmit = isAssignedSpecialist && canUpload
  const canReview = canManage && status === 'In review'

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/admin/tickets/${ticketId}/deliverables`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not load deliverables.')
      setFiles(Array.isArray(data.files) ? data.files : [])
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load deliverables.')
    } finally {
      setLoading(false)
    }
  }, [ticketId])

  useEffect(() => { load() }, [load])

  const patchNotice = (msg: string) => { setNotice(msg); onChanged() }

  const uploadOne = async (entryKey: string, file: File) => {
    const setPhase = (phase: UploadEntry['phase'], progress?: number, err?: string) =>
      setEntries((cur) => cur.map((e) => (e.key === entryKey ? { ...e, phase, ...(progress != null ? { progress } : {}), ...(err ? { error: err } : {}) } : e)))
    try {
      setPhase('hashing', 0)
      const checksum = await sha256Hex(file)
      setPhase('uploading', 0)
      const presignRes = await fetch(`/api/admin/tickets/${ticketId}/deliverables/presign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: file.name, type: file.type || 'application/octet-stream', size: file.size, checksum }),
      })
      const presign = await presignRes.json().catch(() => ({}))
      if (!presignRes.ok) throw new Error(presign.error || 'Could not prepare the upload.')
      const fileId = presign.fileId as number
      if (presign.mode === 'r2') {
        await xhrUpload(presign.url, presign.method || 'PUT', file, { ...(presign.headers || {}), 'Content-Type': file.type || 'application/octet-stream' }, (pct) => setPhase('uploading', pct))
      } else if (presign.mode === 'supabase' && presign.token) {
        const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '')
        if (!base) throw new Error('Storage is not configured on this deployment.')
        await xhrUpload(
          `${base}/storage/v1/object/upload/${presign.bucket}/${presign.path}`,
          'PUT', file,
          { Authorization: `Bearer ${presign.token}`, 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' },
          (pct) => setPhase('uploading', pct),
        )
      } else if (presign.mode === 'supabase') {
        const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '')
        const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
        if (!base || !anon) throw new Error('Storage is not configured on this deployment.')
        await xhrUpload(
          `${base}/storage/v1/object/${presign.bucket}/${presign.path}`,
          'POST', file,
          { apikey: anon, Authorization: `Bearer ${anon}`, 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' },
          (pct) => setPhase('uploading', pct),
        )
      } else {
        throw new Error('Unexpected storage response.')
      }
      setPhase('verifying', 100)
      const completeRes = await fetch(`/api/admin/tickets/${ticketId}/deliverables/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileId }),
      })
      const complete = await completeRes.json().catch(() => ({}))
      if (!completeRes.ok) throw new Error(complete.error || 'Verification failed.')
      setPhase('done', 100)
      await load()
      onChanged()
    } catch (caught) {
      setPhase('error', undefined, caught instanceof Error ? caught.message : 'Upload failed.')
    }
  }

  const addFiles = async (list: FileList | File[]) => {
    const incoming = [...list].filter((f) => f.size > 0)
    if (!incoming.length) return
    // Group 3: photos are converted/downscaled and EXIF-stripped before
    // hashing/upload, so specialists receive a clean JPEG.
    const fresh: UploadEntry[] = []
    for (const [i, original] of incoming.entries()) {
      let file: File = original
      try {
        const prepared = await prepareImageFile(original)
        file = prepared instanceof File ? prepared : new File([prepared], original.name, { type: prepared.type || original.type, lastModified: original.lastModified })
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'We could not read one of those files.')
        continue
      }
      fresh.push({ key: `${Date.now()}-${i}-${original.name}`, file, progress: 0, phase: 'hashing', removable: true })
    }
    if (!fresh.length) return
    setEntries((cur) => [...cur, ...fresh])
    for (const entry of fresh) void uploadOne(entry.key, entry.file)
  }

  const retryEntry = (entry: UploadEntry) => void uploadOne(entry.key, entry.file)
  const dismissEntry = (key: string) => setEntries((cur) => cur.filter((e) => e.key !== key))

  const review = async (action: string) => {
    setBusy(true)
    setNotice('')
    try {
      const res = await fetch(`/api/admin/tickets/${ticketId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...(action === 'request_changes' ? { note: changeNote } : {}) }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not save that decision.')
      setChangeNote('')
      patchNotice(action === 'submit' ? 'Submitted for review.' : action === 'approve' ? 'Approved — ready to deliver.' : 'Changes requested sent to the specialist.')
      await load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not save that decision.')
    } finally {
      setBusy(false)
    }
  }

  const confirmLink = async (fileId: number) => {
    setBusy(true)
    setNotice('')
    try {
      const res = await fetch(`/api/admin/tickets/${ticketId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'confirm_link', fileId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Link check failed.')
      setNotice('External link verified.')
      await load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Link check failed.')
    } finally {
      setBusy(false)
    }
  }

  const addExternal = async () => {
    setBusy(true)
    setNotice('')
    try {
      const res = await fetch(`/api/admin/tickets/${ticketId}/deliverables/external`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(extForm),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not add the link.')
      setExtForm({ url: '', name: '', checksumNote: '' })
      setNotice('External link added.')
      await load()
      onChanged()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not add the link.')
    } finally {
      setBusy(false)
    }
  }

  const removeFile = async (file: DeliverableRow) => {
    setBusy(true)
    try {
      const res = await fetch(`/api/admin/tickets/${ticketId}/deliverables?fileId=${file.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not remove the file.')
      await load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not remove the file.')
    } finally {
      setBusy(false)
    }
  }

  const openDownload = async (file: DeliverableRow) => {
    try {
      const res = await fetch(`/api/admin/tickets/${ticketId}/deliverables/${file.id}/download`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not create a download link.')
      if (data.external) window.open(data.url, '_blank', 'noopener')
      else window.open(data.url, '_blank', 'noopener')
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not create a download link.')
    }
  }

  const openPreview = async (file: DeliverableRow) => {
    try {
      const res = await fetch(`/api/admin/tickets/${ticketId}/deliverables/${file.id}/download`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.url) throw new Error(data.error || 'Could not open a preview.')
      setPreview({ name: file.originalName, url: data.url, kind: file.contentType || '' })
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not open a preview.')
    }
  }

  const currentRoundDrafts = files.filter((f) => f.versionRound === reviewRound && f.status === 'draft')
  const previewKind = preview?.kind || ''
  const canPreview = (f: DeliverableRow) => f.kind === 'file' && /image\/(png|jpe?g|webp|gif|avif)|application\/pdf|text\//.test(f.contentType || '')

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label={`Deliverables for ${ticketRef}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Deliverables</h3>
        <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold text-slate-300">Round {reviewRound}</span>
        {status === 'In review' && <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">Waiting for review</span>}
        {status === 'Approved' && <span className="rounded-full border border-emerald-300/30 bg-emerald-300/10 px-2 py-0.5 text-[10px] font-bold text-emerald-200">Approved</span>}
      </div>

      {status === 'Changes Requested' && reviewNote && (
        <p role="alert" className="mt-3 rounded-xl border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-xs leading-5 text-amber-100">
          Changes requested: {reviewNote}
        </p>
      )}
      {notice && <p role="status" className="mt-3 rounded-xl border border-cyan-300/20 bg-cyan-300/5 px-3 py-2 text-xs leading-5 text-cyan-100">{notice}</p>}
      {error && <p role="alert" className="mt-3 rounded-xl border border-rose-300/30 bg-rose-300/10 px-3 py-2 text-xs leading-5 text-rose-200">{error}</p>}

      <QaChecklist
        briefId={ticketId}
        checklist={props.qaChecklist}
        signedOffAt={props.qaSignedOffAt}
        handoffNote={props.handoffNote}
        disabled={!canUpload && !canReview}
        onSaved={() => onChanged()}
      />

      {canUpload && (
        <>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files) }}
            className={`mt-3 rounded-xl border border-dashed px-3 py-4 text-center transition ${dragOver ? 'border-cyan-300/60 bg-cyan-300/10' : 'border-white/15 bg-white/[0.02]'}`}
          >
            <Upload className="mx-auto size-5 text-cyan-300" />
            <p className="mt-1 text-xs text-slate-300">Drag files here, or choose files. Many files? Send one ZIP instead.</p>
            <p className="mt-0.5 text-[11px] text-slate-500">Documents, spreadsheets, slides and images up to the Settings limit. Uploads go straight to storage.</p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              aria-label="Choose deliverable files"
              onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = '' }}
            />
            <button type="button" onClick={() => fileInputRef.current?.click()} className={`${secondaryButton} mt-2`}>
              <Upload className="size-4" /> Choose files
            </button>
          </div>

          {entries.length > 0 && (
            <ul className="mt-3 space-y-2">
              {entries.map((entry) => (
                <li key={entry.key} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-slate-200">{entry.file.name} <span className="text-slate-500">({formatSize(entry.file.size)})</span></span>
                    <span className="flex items-center gap-2">
                      {entry.phase === 'error' && <button type="button" onClick={() => retryEntry(entry)} className="min-h-11 rounded-lg px-2 font-semibold text-amber-200 hover:bg-white/5">Retry</button>}
                      <button type="button" onClick={() => dismissEntry(entry.key)} aria-label="Dismiss upload" className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5"><X className="size-4" /></button>
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={entry.progress} aria-valuemin={0} aria-valuemax={100}>
                    <div className={`h-full ${entry.phase === 'error' ? 'bg-rose-400' : 'bg-cyan-400'}`} style={{ width: `${entry.progress}%` }} />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {entry.phase === 'hashing' && 'Checking file…'}
                    {entry.phase === 'uploading' && `Uploading… ${entry.progress}%`}
                    {entry.phase === 'verifying' && 'Verifying file…'}
                    {entry.phase === 'done' && 'Uploaded.'}
                    {entry.phase === 'error' && (entry.error || 'Upload failed.')}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 grid gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-3">
            <p className="flex items-center gap-2 text-xs font-semibold text-slate-200"><Link2 className="size-4 text-cyan-300" /> External link (very large files)</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <label>
                <span className={label}>Link (https://…)</span>
                <input value={extForm.url} onChange={(e) => setExtForm((cur) => ({ ...cur, url: e.target.value }))} placeholder="https://drive.google.com/…" className={`${input} mt-1`} />
              </label>
              <label>
                <span className={label}>Name shown to reviewer</span>
                <input value={extForm.name} onChange={(e) => setExtForm((cur) => ({ ...cur, name: e.target.value }))} placeholder="Final pack (Drive)" className={`${input} mt-1`} />
              </label>
            </div>
            <label>
              <span className={label}>Checksum note (optional)</span>
              <input value={extForm.checksumNote} onChange={(e) => setExtForm((cur) => ({ ...cur, checksumNote: e.target.value }))} placeholder="e.g. ZIP sha256 abc123…" className={`${input} mt-1`} />
            </label>
            <p className="text-[11px] leading-4 text-slate-500">External links can change after approval. The reviewer confirms the link opens before approving.</p>
            <div>
              <button type="button" disabled={busy || !extForm.url.trim()} onClick={addExternal} className={secondaryButton}>
                <Link2 className="size-4" /> Add external link
              </button>
            </div>
          </div>
        </>
      )}

      {loading ? (
        <p className="mt-3 flex items-center gap-2 text-xs text-slate-400"><Loader2 className="size-4 animate-spin" /> Loading deliverables…</p>
      ) : files.length === 0 ? (
        <p className="mt-3 text-xs text-slate-500">No deliverables yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-white/10 border-t border-white/10">
          {files.map((file) => (
            <li key={file.id} className="flex flex-wrap items-center gap-2 py-2.5">
              <FileText className="size-4 shrink-0 text-cyan-300" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-slate-100">{file.originalName}</span>
                <span className="block text-[11px] text-slate-500">
                  {file.kind === 'external_link' ? 'External link' : formatSize(file.sizeBytes)} · v{file.versionRound} · {formatDate(file.createdAt)}
                  {file.checksumSha256 ? ` · sha256 ${file.checksumSha256.slice(0, 8)}…` : ''}
                  {file.checksumNote ? ` · ${file.checksumNote}` : ''}
                  {file.deleteAfter && !['expired', 'deleted'].includes(file.status) ? ` · deletes ${formatDate(file.deleteAfter)}` : ''}
                </span>
              </span>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${STATUS_TONE[file.status] || STATUS_TONE.draft}`}>{file.status}</span>
              {file.kind === 'external_link' && file.linkVerifiedAt && <span className="text-[10px] font-bold text-emerald-200">Link verified</span>}
              <span className="flex items-center gap-1">
                {file.kind === 'file' && canPreview(file) && (
                  <button type="button" onClick={() => void openPreview(file)} aria-label={`Preview ${file.originalName}`} className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5"><Eye className="size-4" /></button>
                )}
                <button type="button" onClick={() => void openDownload(file)} aria-label={`Download ${file.originalName}`} className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-cyan-300 hover:bg-white/5"><Download className="size-4" /></button>
                {file.status === 'draft' && (file.uploadedBy === currentUserId || canManage) && (
                  <button type="button" disabled={busy} onClick={() => void removeFile(file)} aria-label={`Remove ${file.originalName}`} className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-300"><Trash2 className="size-4" /></button>
                )}
                {canReview && file.kind === 'external_link' && !file.linkVerifiedAt && file.status === 'submitted' && (
                  <button type="button" disabled={busy} onClick={() => void confirmLink(file.id)} className={`${secondaryButton} !min-h-11 !px-2.5 !text-[11px]`}>
                    <Check className="size-4" /> Confirm link opens
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {preview && (
        <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs font-semibold text-slate-200">Preview: {preview.name}</p>
            <button type="button" onClick={() => setPreview(null)} aria-label="Close preview" className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5"><X className="size-4" /></button>
          </div>
          {previewKind.startsWith('image/') ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview.url} alt={`Preview of ${preview.name}`} className="mt-2 max-h-80 w-full rounded-lg object-contain" loading="lazy" />
          ) : previewKind === 'application/pdf' ? (
            <iframe title={`Preview of ${preview.name}`} src={preview.url} className="mt-2 h-80 w-full rounded-lg bg-white" />
          ) : (
            <p className="mt-2 text-xs text-slate-400">Preview is not available for this file type — use Download.</p>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
        {canSubmit && (
          <button type="button" disabled={busy || currentRoundDrafts.length === 0} onClick={() => void review('submit')} className={primaryButton}>
            <Send className="size-4" /> Submit for review
          </button>
        )}
        {canSubmit && currentRoundDrafts.length === 0 && (
          <span className="text-[11px] text-slate-500">Add at least one file, complete the QA checklist above, then submit.</span>
        )}
        {canReview && (
          <>
            <button type="button" disabled={busy} onClick={() => void review('approve')} className={primaryButton}>
              <Check className="size-4" /> {busy ? 'Approving…' : 'Approve'}
            </button>
            <span className="flex min-w-56 flex-1 items-center gap-2">
              <input value={changeNote} onChange={(e) => setChangeNote(e.target.value)} placeholder="What needs to change?" aria-label="Change request note" className={`${input} flex-1`} />
              <button type="button" disabled={busy || changeNote.trim().length < 3} onClick={() => void review('request_changes')} className={`${secondaryButton} shrink-0`}>
                Request changes
              </button>
            </span>
          </>
        )}
        {status === 'In review' && submittedBy === currentUserId && (
          <span className="text-[11px] text-slate-500">Waiting for an admin or lane lead to review. You can’t approve your own submission.</span>
        )}
      </div>
    </section>
  )
}

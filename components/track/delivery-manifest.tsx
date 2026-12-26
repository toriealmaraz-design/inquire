'use client'

import { useState } from 'react'
import { ClipboardList, Download, FileText, Loader2, ShieldCheck } from 'lucide-react'
import { fileNameFromLink, formatTimestamp, parseFileLinks } from '@/components/intake/trust-terms'

/** Public, no-login record of what was included and what has been recorded so far. */
export type ClientDeliverable = { id: number; name: string; sizeBytes: number; kind: string; versionRound: number }

function formatBytes(bytes: number): string {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function DeliveryManifest({
  ticketId,
  deliverables = [],
  scopeSummary,
  fileUrls,
  revisionCount,
  maxRevisions,
  handoffNote,
  handoffAt,
  qaSignedOffAt,
  delivered,
}: {
  ticketId?: string
  deliverables?: ClientDeliverable[]
  scopeSummary: string[]
  fileUrls: string | null
  revisionCount: number
  maxRevisions: number
  handoffNote: string | null
  handoffAt: string | null
  qaSignedOffAt: string | null
  delivered: boolean
}) {
  const [contact, setContact] = useState('')
  const [dlError, setDlError] = useState('')
  const [dlBusyId, setDlBusyId] = useState<number | null>(null)
  const files = parseFileLinks(fileUrls)

  const downloadDeliverable = async (fileId: number) => {
    setDlError('')
    setDlBusyId(fileId)
    try {
      const res = await fetch('/api/ticket/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticketId, contact, fileId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not create a download link.')
      // Same-tab navigation: popup blockers in in-app browsers swallow
      // window.open, while a plain anchor click follows the signed URL.
      const anchor = document.createElement('a')
      anchor.href = data.url as string
      anchor.rel = 'noopener'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
    } catch (caught) {
      setDlError(caught instanceof Error ? caught.message : 'Could not create a download link.')
    } finally {
      setDlBusyId(null)
    }
  }
  const expired = (fileUrls || '').trim().toLowerCase() === 'expired'
  const handoffTime = formatTimestamp(handoffAt)
  const qaTime = formatTimestamp(qaSignedOffAt)
  const used = Math.min(Math.max(0, Math.floor(revisionCount || 0)), Math.max(1, maxRevisions))

  return (
    <section aria-labelledby="delivery-manifest-title" className="portal-glass mt-6 rounded-3xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p id="delivery-manifest-title" className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.16em] text-[var(--c4)]"><ClipboardList className="size-3.5" /> Delivery manifest and change log</p>
          <p className="mt-2 text-sm text-[#C9DFE8]">A plain record of the scope, files and recorded handoff details for this ticket.</p>
        </div>
        <span className="rounded-full border border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/75 px-3 py-1.5 text-[11px] font-bold text-[var(--ice)]">{delivered ? 'Delivered' : 'Not delivered yet'}</span>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-[rgba(120,208,237,0.22)] bg-[#0C475A]/60 p-4">
          <p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#C9DFE8]">Scope completed</p>
          <ul className="mt-3 grid gap-2 text-sm text-[var(--ice)]">
            {(scopeSummary.length ? scopeSummary : ['The specialist has not recorded a scope summary for this ticket yet.']).map((item) => (
              <li key={item} className="flex items-start gap-2"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--c3)]" /><span className="break-words">{item}</span></li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-[rgba(120,208,237,0.22)] bg-[#0C475A]/60 p-4">
          <p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#C9DFE8]">Files included</p>
          {deliverables.length > 0 && (
            <div className="mt-3">
              <ul className="grid gap-2">
                {deliverables.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-2 text-sm text-[var(--ice)]">
                    <span className="flex min-w-0 items-start gap-2">
                      <FileText className="mt-0.5 size-4 shrink-0 text-[var(--c4)]" />
                      <span className="break-all">{f.name} <span className="text-[#C9DFE8]">v{f.versionRound}{f.sizeBytes ? ` · ${formatBytes(f.sizeBytes)}` : ''}</span></span>
                    </span>
                    <button
                      type="button"
                      disabled={dlBusyId === f.id || !contact.trim()}
                      onClick={() => void downloadDeliverable(f.id)}
                      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--c3)] px-3 text-xs font-bold text-[var(--ink)] disabled:opacity-50"
                    >
                      {dlBusyId === f.id ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />} Download
                    </button>
                  </li>
                ))}
              </ul>
              <label className="mt-3 block text-[11px] text-[#C9DFE8]">
                Phone or email used for this brief (needed to download)
                <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="e.g. 0244… or you@example.com" className="mt-1 h-11 w-full rounded-xl border border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/60 px-3 text-sm text-[var(--ice)] outline-none placeholder:text-[#C9DFE8]/70 focus:border-[var(--c3)]/70" />
              </label>
              <p className="mt-1 text-[11px] text-[#C9DFE8]">Download links expire in 15 minutes.</p>
              {dlError && <p role="alert" className="mt-2 text-xs text-rose-300">{dlError}</p>}
            </div>
          )}
          {files.length ? (
            <ul className="mt-3 grid gap-2">
              {files.map((url) => (
                <li key={url}>
                  <a href={url} rel="noopener noreferrer" className="flex items-start gap-2 text-sm text-[var(--ice)] underline decoration-[#34B8E5]/60 underline-offset-4 transition hover:text-[var(--c4)]">
                    <FileText className="mt-0.5 size-4 shrink-0 text-[var(--c4)]" />
                    <span className="break-all">{fileNameFromLink(url)}</span>
                    <Download className="mt-0.5 size-3.5 shrink-0 text-[#C9DFE8]" />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm leading-6 text-[#C9DFE8]">{expired ? 'Files were attached previously, but they are no longer available.' : 'No files were attached to this brief.'}</p>
          )}
        </div>
      </div>

      <div className="mt-5 border-t border-[rgba(120,208,237,0.22)] pt-5">
        <p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#C9DFE8]">Change log</p>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-xl border border-[rgba(120,208,237,0.22)] bg-[#0A3D4E]/75 px-3 py-2.5">
            <dt className="text-[11px] text-[#C9DFE8]">Revision rounds used</dt>
            <dd className="mt-1 font-bold text-[var(--ice)]">{used} of {maxRevisions} permitted</dd>
          </div>
          <div className="rounded-xl border border-[rgba(120,208,237,0.22)] bg-[#0A3D4E]/75 px-3 py-2.5">
            <dt className="text-[11px] text-[#C9DFE8]">Quality assurance sign-off</dt>
            <dd className="mt-1 font-bold text-[var(--ice)]">{qaTime ? `Signed off ${qaTime}` : 'Not recorded yet'}</dd>
          </div>
        </dl>

        {handoffNote ? (
          <blockquote className="mt-4 rounded-2xl border border-[rgba(120,208,237,0.22)] bg-[#0A3D4E]/75 p-4">
            <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[var(--ice)]">{handoffNote}</p>
            <footer className="mt-3 flex items-center gap-2 text-[11px] text-[#C9DFE8]">
              <ShieldCheck className="size-3.5 shrink-0 text-[var(--c4)]" />
              Handoff note recorded {handoffTime || 'at a time that has not been recorded'}
            </footer>
          </blockquote>
        ) : (
          <p role="status" className="mt-4 rounded-2xl border border-[rgba(120,208,237,0.22)] bg-[#0A3D4E]/75 p-4 text-sm leading-6 text-[#C9DFE8]">
            No handoff note has been recorded yet. The specialist&apos;s note will appear here with its timestamp once it is added.
          </p>
        )}
      </div>
    </section>
  )
}

export default DeliveryManifest

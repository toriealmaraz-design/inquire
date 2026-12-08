'use client'

import { useCallback, useEffect, useState } from 'react'
import { Archive, Database, Download, ExternalLink, FileJson, FileSpreadsheet, HardDriveDownload, ShieldCheck } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState, Modal, dangerButton, formatDate, input, label, panel, primaryButton, secondaryButton } from '@/components/admin/ui'

type SummaryRow = { type: string; count: number | null; label: string; description: string; columns: string[] }
type Summary = { rows: SummaryRow[]; includeUsers: boolean; backup?: { lastAt: string | null; docsUrl: string } }

const FILTER_FIELDS = [
  { key: 'from', label: 'From', type: 'date' },
  { key: 'to', label: 'To', type: 'date' },
  { key: 'status', label: 'Status', type: 'text' },
  { key: 'lane', label: 'Lane', type: 'text' },
  { key: 'specialist', label: 'Specialist', type: 'text' },
] as const

export function ExportsPanel() {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState<{ row: SummaryRow; format: 'csv' | 'json' } | null>(null)
  const [confirmAll, setConfirmAll] = useState(false)
  const [notice, setNotice] = useState('')
  const [exporting, setExporting] = useState(false)

  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString()

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`/api/admin/exports/summary${query ? `?${query}` : ''}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not load exports.')
      setSummary(data)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load exports.')
    } finally {
      setLoading(false)
    }
  }, [query])

  useEffect(() => { load() }, [load])

  const download = (row: SummaryRow, format: 'csv' | 'json') => {
    if (exporting) return
    setExporting(true)
    const url = `/api/admin/exports?type=${row.type}&format=${format}${query ? `&${query}` : ''}`
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.rel = 'noopener'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setConfirm(null)
    setNotice(`Downloading ${row.label} (${format.toUpperCase()})${typeof row.count === 'number' ? ` — ${row.count} row(s)` : ''}. This export is logged.`)
    window.setTimeout(() => setExporting(false), 4000)
  }

  const downloadAll = () => {
    if (exporting) return
    setExporting(true)
    const anchor = document.createElement('a')
    anchor.href = `/api/admin/exports/all${query ? `?${query}` : ''}`
    anchor.rel = 'noopener'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setConfirmAll(false)
    setNotice('Downloading the full archive (ZIP). This export is logged.')
    window.setTimeout(() => setExporting(false), 4000)
  }

  return (
    <div className="mt-6 flex flex-col gap-4">
      <section className={`${panel} p-5`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Data and exports</h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400">
              Server-generated CSV or JSON. Columns are allow-listed, so password hashes, auth IDs, session tokens, API keys, bot tokens, and push keys are never included. Exports are rate limited and logged.
            </p>
          </div>
          <button type="button" onClick={() => setConfirmAll(true)} disabled={exporting} className={primaryButton}><Archive className="size-4" /> Export everything (ZIP)</button>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
          {FILTER_FIELDS.map((field) => (
            <label key={field.key}>
              <span className={label}>{field.label}</span>
              <input
                type={field.type}
                value={filters[field.key] || ''}
                onChange={(event) => setFilters({ ...filters, [field.key]: event.target.value })}
                className={`${input} mt-1`}
                placeholder={field.type === 'text' ? 'Any' : undefined}
              />
            </label>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={load} className={secondaryButton}>Apply filters</button>
          <button type="button" onClick={() => setFilters({})} className={secondaryButton}>Clear</button>
          <span className="text-[11px] text-slate-500">Up to six downloads per hour per account.</span>
        </div>
        {notice && <p role="status" className="mt-3 rounded-xl border border-cyan-300/20 bg-cyan-300/5 px-3 py-2 text-xs text-cyan-100">{notice}</p>}
      </section>

      <BackupCard backup={summary?.backup} />

      {loading ? <LoadingState label="Counting export rows…" /> : error ? <ErrorState message={error} onRetry={load} /> : !summary || summary.rows.length === 0 ? (
        <EmptyState title="No exportable tables" hint="Check the database setup, then try again." icon={<Database className="size-5" />} />
      ) : (
        <section className={`${panel} overflow-hidden`}>
          <div className="max-w-full overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <caption className="sr-only">Exportable tables with row counts and download options</caption>
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-[.12em] text-slate-500">
                  <th scope="col" className="px-4 py-3">Table</th>
                  <th scope="col" className="px-4 py-3">Rows</th>
                  <th scope="col" className="px-4 py-3">Columns included</th>
                  <th scope="col" className="px-4 py-3 text-right">Download</th>
                </tr>
              </thead>
              <tbody>
                {summary.rows.map((row) => (
                  <tr key={row.type} className="border-b border-white/[.06] align-top hover:bg-white/[.035]">
                    <td className="px-4 py-3"><span className="block font-semibold text-white">{row.label}</span><span className="mt-0.5 block max-w-[34ch] text-[11px] leading-4 text-slate-500">{row.description}</span></td>
                    <td className="px-4 py-3 text-slate-200">{row.count === null ? <span className="text-slate-500">—</span> : row.count}</td>
                    <td className="px-4 py-3 text-[11px] leading-5 text-slate-400">{row.columns.join(', ')}</td>
                    <td className="px-4 py-3">
                      <span className="flex justify-end gap-2">
                        <button type="button" onClick={() => setConfirm({ row, format: 'csv' })} disabled={exporting} className={`${secondaryButton} !min-h-11 !px-3 !text-xs`}><FileSpreadsheet className="size-3.5" /> CSV</button>
                        <button type="button" onClick={() => setConfirm({ row, format: 'json' })} disabled={exporting} className={`${secondaryButton} !min-h-11 !px-3 !text-xs`}><FileJson className="size-3.5" /> JSON</button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!summary.includeUsers && <p className="border-t border-white/10 px-4 py-3 text-[11px] text-slate-500">Staff account export is owner-only and hidden from this list.</p>}
        </section>
      )}

      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={`Download ${confirm?.row.label || 'table'} ${confirm ? confirm.format.toUpperCase() : ''}`}
        description={confirm ? `This downloads one ${confirm.format.toUpperCase()} file (${confirm.row.label}) containing ${confirm.row.count === null ? 'the matching' : `${confirm.row.count}`} row(s) with these columns: ${confirm.row.columns.join(', ')}. It contains no passwords, tokens, or API keys.` : undefined}
        footer={<>
          <button type="button" onClick={() => setConfirm(null)} className={secondaryButton}>Cancel</button>
          <button type="button" onClick={() => confirm && download(confirm.row, confirm.format)} disabled={exporting} className={primaryButton}><Download className="size-4" /> {exporting ? 'Preparing…' : `Download ${confirm ? confirm.format.toUpperCase() : ''}`}</button>
        </>}
      />

      <Modal
        open={confirmAll}
        onClose={() => setConfirmAll(false)}
        title="Export everything"
        description="This downloads one ZIP archive containing a CSV and a JSON file for each table, plus a README listing every column and the export time. Staff accounts are included only for the owner. No raw database dump, passwords, tokens, or API keys are included."
        footer={<>
          <button type="button" onClick={() => setConfirmAll(false)} className={secondaryButton}>Cancel</button>
          <button type="button" onClick={downloadAll} disabled={exporting} className={primaryButton}><HardDriveDownload className="size-4" /> {exporting ? 'Preparing…' : 'Download ZIP'}</button>
        </>}
      />
    </div>
  )
}

function BackupCard({ backup }: { backup?: { lastAt: string | null; docsUrl: string } }) {
  return (
    <section className={`${panel} flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between`}>
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300"><ShieldCheck className="size-5" /></span>
        <div>
          <h3 className="text-sm font-bold text-white">Provider backup</h3>
          <p className="mt-1 text-xs leading-5 text-slate-400">Backups are managed by Supabase. Last provider backup: <strong className="text-slate-200">{backup?.lastAt ? formatDate(backup.lastAt) : 'not reported here'}</strong>. This page never exposes a raw database dump.</p>
        </div>
      </div>
      <a href={backup?.docsUrl || 'https://supabase.com/docs/guides/platform/backups'} target="_blank" rel="noreferrer" className={secondaryButton}><ExternalLink className="size-4" /> Backup docs</a>
    </section>
  )
}

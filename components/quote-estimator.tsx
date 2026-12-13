'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, Plus } from 'lucide-react'

type Track = 'academic' | 'media' | 'systems'
type CategoryId = 'proofreading' | 'code-debugging' | 'data-analysis' | 'slide-design' | 'study-guides'

export type QuoteSelection = {
  category: string
  track: Track
  academicLevel: string
  volume: number
  unit: string
  urgency: string
  citationAudit: boolean
  low: number
  high: number
}

const categories: { id: CategoryId; title: string; track: Track; unit: string; lowRate: number; highRate: number }[] = [
  { id: 'proofreading', title: 'Proofreading', track: 'academic', unit: 'pages', lowRate: 8, highRate: 14 },
  { id: 'code-debugging', title: 'Code review', track: 'systems', unit: 'hours', lowRate: 35, highRate: 55 },
  { id: 'data-analysis', title: 'Data analysis', track: 'systems', unit: 'hours', lowRate: 30, highRate: 48 },
  { id: 'slide-design', title: 'Slide design', track: 'media', unit: 'slides', lowRate: 12, highRate: 20 },
  { id: 'study-guides', title: 'Study guide', track: 'academic', unit: 'modules', lowRate: 18, highRate: 30 },
]

const levels: Record<string, number> = { Diploma: 0.9, Undergraduate: 1, Masters: 1.2, Doctoral: 1.4 }
const control = 'mt-2 min-h-12 w-full rounded-xl border border-white/15 bg-[#0a1924] px-3 text-base text-white outline-none focus:border-cyan-300/60'

export function QuoteEstimator({ urgency, setUrgency, onChange, initialTrack }: { urgency: string; setUrgency: (value: string) => void; onChange: (selection: QuoteSelection) => void; initialTrack?: Track }) {
  const [categoryId, setCategoryId] = useState<CategoryId>(() => categories.find((item) => item.track === initialTrack)?.id ?? 'proofreading')
  const [academicLevel, setAcademicLevel] = useState('Undergraduate')
  const [volume, setVolume] = useState(6)
  const [citationAudit, setCitationAudit] = useState(false)
  const selected = categories.find((item) => item.id === categoryId) ?? categories[0]
  const selection = useMemo(() => {
    const level = levels[academicLevel] ?? 1
    const multiplier = urgency === '24-Hour Priority' ? 1.25 : urgency === '48-Hour' ? 1.1 : 1
    const audit = citationAudit ? 15 : 0
    return {
      category: selected.title, track: selected.track, academicLevel, volume, unit: selected.unit, urgency, citationAudit,
      low: Math.round(selected.lowRate * volume * level * multiplier + audit),
      high: Math.round(selected.highRate * volume * level * multiplier + audit),
    }
  }, [academicLevel, citationAudit, selected, urgency, volume])

  useEffect(() => onChange(selection), [onChange, selection])

  return (
    <section aria-labelledby="quote-estimator-title" className="rounded-2xl border border-white/15 bg-white/[.04] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-4">
        <h3 id="quote-estimator-title" className="text-lg font-bold text-white">Price estimate</h3>
        <span className="text-base font-semibold text-slate-300">GHS</span>
      </div>
      <label htmlFor="consultation-category" className="mt-5 block text-base font-semibold text-slate-200">Service</label>
      <select id="consultation-category" value={categoryId} onChange={(event) => setCategoryId(event.target.value as CategoryId)} className={control}>
        {categories.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="academic-level" className="block text-base font-semibold text-slate-200">Level</label>
          <select id="academic-level" value={academicLevel} onChange={(event) => setAcademicLevel(event.target.value)} className={control}>{Object.keys(levels).map((level) => <option key={level}>{level}</option>)}</select>
        </div>
        <div>
          <div className="flex items-center justify-between gap-3"><label htmlFor="quote-volume" className="text-base font-semibold text-slate-200">Size</label><span className="text-base text-cyan-100">{volume} {selected.unit}</span></div>
          <input id="quote-volume" aria-label={`Size in ${selected.unit}`} type="range" min="1" max="20" value={volume} onChange={(event) => setVolume(Number(event.target.value))} className="mt-5 h-3 w-full accent-cyan-300" />
        </div>
      </div>
      <fieldset className="mt-5">
        <legend className="text-base font-semibold text-slate-200">Deadline</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {[
            ['Standard', '3–5 days'],
            ['48-Hour', '+10%'],
            ['24-Hour Priority', '+25%'],
          ].map(([value, label]) => (
            <button key={value} type="button" aria-pressed={urgency === value} onClick={() => setUrgency(value)} className={`min-h-12 rounded-xl border px-2 py-2 text-center text-base font-semibold transition ${urgency === value ? 'border-cyan-300/60 bg-cyan-300/10 text-cyan-100' : 'border-white/10 bg-white/[.03] text-slate-300 hover:border-white/20'}`}>
              <span className="block">{label}</span>
              {value !== 'Standard' && <span className="mt-0.5 block text-base font-normal text-slate-400">{value === '48-Hour' ? '48 hours' : '24 hours'}</span>}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="mt-4 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[.03] px-3 py-2 text-base text-slate-200">
        <input type="checkbox" checked={citationAudit} onChange={(event) => setCitationAudit(event.target.checked)} className="size-5 accent-cyan-300" />
        <span className="flex-1">Citation check</span><span className="flex items-center gap-1 font-semibold text-cyan-100"><Plus className="size-4" />GHS 15</span>
      </label>
      <div aria-live="polite" className="mt-5 flex flex-wrap items-end justify-between gap-3 border-t border-white/10 pt-4">
        <div><p className="text-base text-slate-300">Estimated range</p><p className="mt-1 text-2xl font-bold text-white">GHS {selection.low}–{selection.high}</p></div>
        <span className="inline-flex items-center gap-2 text-base text-cyan-100"><Check className="size-4" />Estimate only</span>
      </div>
    </section>
  )
}

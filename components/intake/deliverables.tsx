'use client'

import { Check, ListChecks } from 'lucide-react'
import { useIntake } from '@/app/intake/provider'

const options = [
  'Source code with inline comments',
  'Readme and setup guide',
  'References in your citation style',
  'Speaker notes',
  'Annotated bibliography',
  'Editable slide master',
  'Data dictionary and codebook',
  'Quality assurance and test notes',
]

/** Saved with the draft and appended to the brief the specialist receives. */
export function DeliverableChecklist() {
  const { deliverables, setDeliverables } = useIntake()
  const toggle = (item: string) => setDeliverables(
    deliverables.includes(item) ? deliverables.filter((value) => value !== item) : [...deliverables, item],
  )

  return (
    <fieldset className="mt-6 rounded-2xl border border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/60 p-5">
      <legend className="flex items-center gap-2 px-1 text-xs font-bold uppercase tracking-[.16em] text-[var(--c4)]"><ListChecks className="size-3.5" /> Deliverables checklist</legend>
      <p className="mt-2 text-xs leading-5 text-[#C9DFE8]">Tick what should be included. Selections travel with your brief — nothing extra is charged until a specialist confirms scope.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {options.map((item) => {
          const selected = deliverables.includes(item)
          return (
            <button key={item} type="button" aria-pressed={selected} onClick={() => toggle(item)} className={`portal-focus flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${selected ? 'border-[var(--c3)]/60 bg-[var(--c3)]/10 text-[var(--ice)]' : 'border-[rgba(120,208,237,0.22)] bg-white/[.03] text-[#C9DFE8] hover:border-[var(--c3)]/40'}`}>
              <span className={`flex size-3.5 items-center justify-center rounded-full border ${selected ? 'border-[var(--c3)] bg-[var(--c3)] text-[var(--ink)]' : 'border-[#94A3B8]'}`}>{selected && <Check className="size-2.5" />}</span>
              {item}
            </button>
          )
        })}
      </div>
      <p aria-live="polite" className="mt-3 text-[11px] text-[#C9DFE8]">{deliverables.length ? `${deliverables.length} selected · added to your brief automatically` : 'No extras selected yet — your brief still works as-is.'}</p>
    </fieldset>
  )
}

'use client'

import { BookOpen, Code2, FileText, Wrench, type LucideIcon } from 'lucide-react'
import { quickScopePresets, quoteForPreset, type QuickScopePreset } from './quick-scope'
import { urgencyLabel } from './trust-terms'

const icons: Record<string, LucideIcon> = {
  'code-fix': Code2,
  research: BookOpen,
  slides: FileText,
  system: Wrench,
}

/** Four fast starting points layered on top of the full intake — never a replacement for it. */
export function QuickScopePresets({ activeId, onSelect }: { activeId: string; onSelect: (preset: QuickScopePreset) => void }) {
  return (
    <section aria-labelledby="quick-scope-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id="quick-scope-title" className="text-sm font-semibold text-[var(--ice)]">Start with a quick scope</p>
        <span className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#C9DFE8]">Four starting points · everything stays editable</span>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {quickScopePresets.map((preset) => {
          const Icon = icons[preset.id] ?? Code2
          const selected = preset.id === activeId
          return (
            <button key={preset.id} type="button" onClick={() => onSelect(preset)} aria-pressed={selected} className={`portal-glass portal-sheen group relative overflow-hidden rounded-2xl p-3.5 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--c3)]/40 ${selected ? 'border-[var(--c3)]/70 bg-[var(--c3)]/[.07] ring-1 ring-[#34B8E5]/40' : ''}`}>
              <span className="absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-[#34B8E5]/50 to-transparent opacity-0 transition group-hover:opacity-100" aria-hidden="true" />
              <span className="flex items-center gap-2">
                <span className={`flex size-8 items-center justify-center rounded-lg border text-[var(--c4)] transition ${selected ? 'border-[var(--c3)]/50 bg-[var(--c3)]/20' : 'border-[rgba(120,208,237,0.22)] bg-[var(--c3)]/10 group-hover:bg-[var(--c3)]/15'}`}><Icon className="size-4" /></span>
                <strong className="text-[13px] font-bold leading-tight text-[var(--ice)]">{preset.label}</strong>
              </span>
              <span className="mt-2 block text-[11px] leading-4 text-[#C9DFE8]">{preset.hint}</span>
              <span className="mt-2 block text-[10px] font-bold leading-4 text-[var(--c4)]">{quoteForPreset(preset).volume} {quoteForPreset(preset).unit} · {urgencyLabel(preset.urgency)}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

'use client'
type Chip = { value: string; label: string }
export function FilterChips({ chips, value, onChange, className = '' }: { chips: Chip[]; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <div className={`flex flex-wrap gap-2 ${className}`.trim()} role="radiogroup">
      {chips.map((c) => {
        const active = c.value === value
        return (
          <button
            key={c.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(c.value)}
            className={`min-h-9 rounded-[999px] px-3 text-sm font-medium transition-colors border ${active ? 'bg-[var(--c3)] text-[var(--ink)] border-[var(--c3)]' : 'bg-transparent text-[var(--ice)] border-[rgba(120,208,237,0.30)] hover:bg-[rgba(120,208,237,0.10)]'}`}
          >
            {c.label}
          </button>
        )
      })}
    </div>
  )
}

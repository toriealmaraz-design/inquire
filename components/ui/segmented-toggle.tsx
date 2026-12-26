'use client'
type Option = { value: string; label: string }
export function SegmentedToggle({ options, value, onChange, className = '' }: { options: Option[]; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <div className={`inline-flex rounded-[12px] border border-[rgba(120,208,237,0.22)] bg-[#0A3D4E] p-1 ${className}`.trim()} role="radiogroup">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`min-h-9 rounded-[9px] px-3 text-sm font-medium transition-colors ${active ? 'bg-[var(--c3)] text-[var(--ink)]' : 'text-[var(--ice)] hover:bg-[rgba(120,208,237,0.10)]'}`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

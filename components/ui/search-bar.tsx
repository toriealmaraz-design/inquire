'use client'
import { Search } from 'lucide-react'
export function SearchBar({ value, onChange, placeholder = 'Search...', className = '' }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <label className={`flex min-h-11 items-center gap-2 rounded-[12px] border border-[rgba(120,208,237,0.24)] bg-[#0A3D4E] px-3 text-[var(--ice)] focus-within:border-[var(--c3)] focus-within:ring-2 focus-within:ring-[var(--c4)]/30 ${className}`.trim()}>
      <Search className="size-4 shrink-0 text-[var(--c4)]" aria-hidden="true" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-sm text-[var(--ice)] placeholder:text-[#B9D7E3] outline-none"
      />
    </label>
  )
}

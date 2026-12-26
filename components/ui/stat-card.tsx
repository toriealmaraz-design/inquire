// StatCard component
import { ReactNode } from 'react'
import { IconChip } from './icon-chip'

export interface StatCardProps {
  className?: string
  icon?: ReactNode
  value: string | number
  label: string
  subtitle?: string
}

export function StatCard({ className = '', icon, value, label, subtitle }: StatCardProps): ReactNode {
  return (
    <div className={`rounded-[20px] bg-[#0A3D4E] border border-[rgba(120,208,237,0.22)] p-4 text-left ${className}`.trim()}>
      {icon ? <div className="mb-3"><IconChip>{icon}</IconChip></div> : null}
      <div className="font-display text-2xl font-bold tracking-tight text-[var(--ice)]">{value}</div>
      <p className="mt-1 text-sm font-medium text-[var(--c5)]">{label}</p>
      {subtitle ? <p className="mt-1 text-xs text-[#C9DFE8]">{subtitle}</p> : null}
    </div>
  )
}

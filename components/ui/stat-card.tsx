// StatCard component
import { ReactNode } from 'react'

export interface StatCardProps {
  className?: string
  icon?: ReactNode
  value: string | number
  label: string
  subtitle?: string
}

export function StatCard({ className, icon, value, label, subtitle }: StatCardProps): ReactNode {
  return (
    <div
      className="
        rounded-lg bg-[var(--gn-bg)]
        border border-[var(--gn-border)]/50
        p-6 text-center transition-colors
        hover:bg-[var(--gn-bg)/80]
        ${className || ''}
      "
    >
      {icon && <div className="mb-3 size-6 mx-auto" />}
      <div>
        <span className="font-display font-bold text-[var(--gn-ink)]">{value}</span>
      </div>
      <p className="text-sm text-[var(--gn-muted)] mb-1">{label}</p>
      {subtitle && <p className="text-xs text-[var(--gn-muted)]">{subtitle}</p>}
    </div>
  )
}
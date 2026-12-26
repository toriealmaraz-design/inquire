// Badge component
import { ReactNode } from 'react'

export type BadgeVariant = 'info' | 'success' | 'warning' | 'default'

export interface BadgeProps {
  children: ReactNode
  variant?: BadgeVariant
  className?: string
}

export function Badge({ children, variant = 'default', className }: BadgeProps): ReactNode {
  const variantClasses = {
    info: 'bg-[rgba(52,184,229,0.18)] text-[var(--c4)] border border-[rgba(52,184,229,0.28)]',
    success: 'bg-[rgba(143,227,176,0.16)] text-[var(--success-on-dark)] border border-[rgba(143,227,176,0.24)]',
    warning: 'bg-[rgba(255,210,122,0.16)] text-[var(--warning-on-dark)] border border-[rgba(255,210,122,0.24)]',
    default: 'bg-[rgba(187,231,246,0.10)] text-[var(--ice)] border border-[rgba(187,231,246,0.18)]',
  }

  const classes = `inline-flex items-center rounded-[999px] px-2.5 py-1 text-xs font-medium gap-1 ${variantClasses[variant]}`

  return (
    <span className={className ? `${classes} ${className}` : classes}>
      {children}
    </span>
  )
}

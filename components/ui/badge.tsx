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
    info: 'bg-[var(--gn-bg)/30] text-[var(--gn-accent)]',
    success: 'bg-green-600/20 text-green-400',
    warning: 'bg-yellow-600/20 text-yellow-300',
    default: 'bg-[var(--gn-border)/30] text-[var(--gn-muted)]',
  }

  const classes = `
    inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium
    ${variantClasses[variant]}
    gap-1
  `

  return (
    <span className={className ? `${classes} ${className}` : classes}>
      {children}
    </span>
  )
}

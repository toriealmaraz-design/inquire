// Card component
import { ReactNode } from 'react'

export interface CardProps {
  className?: string
  elevated?: boolean
  children: ReactNode
}

export function Card({ className, elevated = false, children }: CardProps): ReactNode {
  const baseClasses = `
    rounded-lg bg-[var(--gn-bg)]
    border border-[var(--gn-border)]/50
    p-4 transition-colors
    hover:bg-[var(--gn-bg)/80]
  `

  const elevationClasses = elevated
    ? 'shadow-lg'
    : ''

  return (
    <div className={baseClasses + (elevationClasses ? ` ${elevationClasses}` : '') + (className ? ` ${className}` : '')}>
      {children}
    </div>
  )
}

"use client"
// EmptyState component
import { ReactNode } from 'react'

export interface EmptyStateProps {
  icon?: ReactNode
  title?: string
  description?: string
  button?: {
    label: string
    onClick: () => void
    variant?: 'primary' | 'secondary'
  }
  className?: string
}

export function EmptyState({
  icon,
  title,
  description,
  button,
  className,
}: EmptyStateProps): ReactNode {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-[var(--gn-muted)] ${className || ''}">
      {icon && <div className="mb-4">{icon}</div>}
      {title && <h3 className="font-medium text-[var(--gn-ink)] mb-2">{title}</h3>}
      {description && <p>{description}</p>}
      {button && (
        <button
          onClick={button.onClick}
          className="mt-4 rounded-md px-4 py-2 text-sm font-medium transition-colors
            ${button.variant === 'primary' ? 'bg-[var(--gn-accent)] text-[var(--gn-bg)]' : 'bg-[var(--gn-bg-elevated)] text-[var(--gn-ink)] hover:bg-[var(--gn-bg)]/80'}"
        >
          {button.label}
        </button>
      )}
    </div>
  )
}
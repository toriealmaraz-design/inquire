"use client"
// ErrorState component
import { ReactNode } from 'react'

export interface ErrorStateProps {
  title?: string
  message: string
  requestId?: string
  retry?: {
    label: string
    onClick: () => void
  }
  className?: string
}

export function ErrorState({
  title,
  message,
  requestId,
  retry,
  className,
}: ErrorStateProps): ReactNode {
  return (
    <div className="rounded-lg bg-[var(--gn-bg)]/50 border border-[var(--gn-border)]/50 p-6 ${className || ''}">
      {title && <h3 className="text-lg font-bold text-[var(--gn-ink)] mb-3">{title}</h3>}
      <p className="text-[var(--gn-muted)] mb-4">{message}</p>
      {requestId && (
        <p className="text-sm text-[var(--gn-muted)] mb-4">
          Request ID: {requestId}
        </p>
      )}
      {retry && (
        <button
          onClick={retry.onClick}
          className="rounded-md px-4 py-2 text-sm font-medium transition-colors
            bg-[var(--gn-accent)] text-[var(--gn-bg)] hover:bg-[var(--gn-bg)]/90"
        >
          {retry.label}
        </button>
      )}
    </div>
  )
}
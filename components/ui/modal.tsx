"use client"
// Modal component
import { ReactNode, useState } from 'react'

export interface ModalProps {
  children: ReactNode
  className?: string
  onClose?: () => void
}

export function Modal({ children, className, onClose }: ModalProps): ReactNode {
  return (
    <div className="fixed inset-0 z-50">
      <div
        className="
          bg-[var(--gn-bg)]
          border2 border-[var(--gn-border)]/50
          rounded-xl
          shadow-2xl
          p-6
          transform
          translateY(-100%)
          transition-transform
          scale-95
          data-[open]:translateY(0)
          data-[open]:scale-100
          data-[open]:transition-all
          data-[open]:duration-200
        "
        role="dialog"
        aria-modal="true"
      >
        <div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="absolute top-3 right-3 rounded-full p-1 text-[var(--gn-muted)] hover:text-[var(--gn-accent)]"
          >
            <span className="size-4" />
          </button>
          <div>{children}</div>
        </div>
      </div>
    </div>
  )
}
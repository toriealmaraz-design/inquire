'use client'

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, X } from 'lucide-react'

type ToastItem = {
  id: number
  message: string
  reference?: string
  retryLabel?: string
  onRetry?: () => void
}

type ToastContextValue = {
  showError: (message: string, options?: { reference?: string; retryLabel?: string; onRetry?: () => void }) => void
}

const ToastContext = createContext<ToastContextValue>({ showError: () => {} })

export function useToast() {
  return useContext(ToastContext)
}

/**
 * Group 4 toast surface: short plain error messages with an optional
 * "Reference: abc123" (matching the server log) and a retry action.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id))
  }, [])

  const showError = useCallback<ToastContextValue['showError']>((message, options) => {
    const id = nextId.current++
    setToasts((current) => [...current.slice(-2), { id, message, reference: options?.reference, retryLabel: options?.retryLabel, onRetry: options?.onRetry }])
    window.setTimeout(() => dismiss(id), 8000)
  }, [dismiss])

  return (
    <ToastContext.Provider value={{ showError }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[80] flex flex-col items-center gap-2 px-4 lg:bottom-6" aria-live="polite">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-rose-300/30 bg-[#160b14]/95 px-4 py-3 shadow-2xl shadow-black/50 backdrop-blur"
          >
            <AlertCircle className="size-5 shrink-0 text-rose-300" />
            <p className="min-w-0 flex-1 text-sm leading-5 text-rose-50">
              {toast.message}
              {toast.reference && <span className="mt-0.5 block text-xs text-rose-200/80">Reference: {toast.reference}</span>}
            </p>
            {toast.onRetry && (
              <button
                type="button"
                onClick={() => { toast.onRetry?.(); dismiss(toast.id) }}
                className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-rose-300/40 px-3 text-xs font-bold text-rose-100 hover:bg-rose-300/10"
              >
                {toast.retryLabel || 'Retry'}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss message"
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-rose-200/80 hover:text-rose-100"
            >
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

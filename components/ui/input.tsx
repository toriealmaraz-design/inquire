import * as React from 'react'
import { cn } from '@/lib/utils'

export function Input({ className, type = 'text', ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      className={cn(
        'flex min-h-11 h-11 w-full rounded-[12px] border border-[rgba(120,208,237,0.24)] bg-[#0A3D4E] px-3 py-2 text-sm text-[var(--ice)] placeholder:text-[#B9D7E3] outline-none transition-colors',
        'focus-visible:border-[var(--c3)] focus-visible:ring-2 focus-visible:ring-[var(--c4)]/30 focus-visible:ring-offset-0',
        'disabled:cursor-not-allowed disabled:opacity-40',
        className,
      )}
      {...props}
    />
  )
}

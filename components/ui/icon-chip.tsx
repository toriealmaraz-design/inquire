import type { ReactNode } from 'react'
export function IconChip({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`inline-flex size-8 items-center justify-center rounded-[8px] bg-[var(--c3)] text-[var(--ink)] [&_svg]:size-4 ${className}`.trim()}>
      {children}
    </div>
  )
}

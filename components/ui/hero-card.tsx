import type { ReactNode } from 'react'
export function HeroCard({ title, body, actions, className = '' }: { title: string; body?: string; actions?: ReactNode; className?: string }) {
  return (
    <div className={`rounded-[20px] bg-[var(--c3)] p-6 text-[var(--ink)] ${className}`.trim()}>
      <h2 className="font-display text-2xl font-bold tracking-tight">{title}</h2>
      {body ? <p className="mt-2 max-w-[60ch] text-sm leading-7 text-[#083848]">{body}</p> : null}
      {actions ? <div className="mt-5 flex flex-wrap gap-3">{actions}</div> : null}
    </div>
  )
}

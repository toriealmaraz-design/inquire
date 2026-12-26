import type { ReactNode } from 'react'
import Link from 'next/link'

export type BottomNavItem = { href: string; label: string; icon?: ReactNode; active?: boolean }
export function BottomNav({ items }: { items: BottomNavItem[] }) {
  return (
    <nav className="grid grid-flow-col auto-cols-fr gap-1 border-t border-[rgba(255,255,255,0.12)] bg-[var(--c2)] px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2" aria-label="Bottom navigation">
      {items.map((item) => (
        <Link key={item.href} href={item.href} className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-[14px] px-2 text-[11px] font-medium transition-colors ${item.active ? 'text-white' : 'text-white/75 hover:text-white'}`}>
          <span className={`relative inline-flex size-8 items-center justify-center rounded-[10px] ${item.active ? 'bg-[var(--c3)] text-[var(--ink)]' : ''}`}>
            {item.icon}
            {item.active ? <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-[var(--c5)]" /> : null}
          </span>
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>
  )
}

import type { ReactNode } from 'react'
import Link from 'next/link'

export type SidebarItem = { href: string; label: string; icon?: ReactNode; active?: boolean }
export function Sidebar({ brand, items, footer }: { brand?: ReactNode; items: SidebarItem[]; footer?: ReactNode }) {
  return (
    <aside className="flex min-h-full w-full flex-col bg-[var(--c2)] px-4 py-5 text-white">
      <div className="mb-6 flex items-center gap-3">{brand}</div>
      <nav className="flex flex-1 flex-col gap-1" aria-label="Sidebar">
        {items.map((item) => (
          <Link key={item.href} href={item.href} className={`flex min-h-11 items-center gap-3 rounded-[12px] px-3 text-sm font-medium transition-colors ${item.active ? 'bg-[rgba(255,255,255,0.16)] text-white' : 'text-white/85 hover:bg-[rgba(255,255,255,0.10)] hover:text-white'}`}>
            {item.icon ? <span className="size-5 shrink-0">{item.icon}</span> : null}
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>
      {footer ? <div className="mt-6 border-t border-white/15 pt-4">{footer}</div> : null}
    </aside>
  )
}

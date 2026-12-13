import type { ReactNode } from 'react'
import { BrandLogo } from '@/components/branding'
import { SiteFooter } from '@/components/site-footer'

export function PageShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col overflow-x-hidden bg-[#06121d] text-slate-100">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3 sm:px-6">
          <a href="/" className="flex min-h-12 items-center gap-3">
            <BrandLogo width={40} height={40} className="size-10 rounded-xl object-cover" />
            <span className="hidden font-semibold text-white sm:inline">Gemini Nexus</span>
          </a>
          <nav aria-label="Main actions" className="flex items-center gap-2">
            <a href="/intake" className="flex min-h-12 items-center rounded-lg bg-cyan-300 px-3 text-base font-bold text-slate-950">Start a brief</a>
            <a href="/track" className="flex min-h-12 items-center rounded-lg border border-white/20 px-3 text-base font-semibold text-white">Track a ticket</a>
          </nav>
        </div>
      </header>
      <section className="mx-auto w-full max-w-3xl flex-1 px-5 py-8 sm:px-6 sm:py-12">
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 text-base leading-relaxed text-slate-300">{subtitle}</p>}
        <div className="mt-7 flex flex-col gap-6 text-base leading-relaxed text-slate-300">{children}</div>
      </section>
      <SiteFooter />
    </main>
  )
}

export function Block({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-bold text-white">{heading}</h2>
      <div className="mt-2 text-base leading-relaxed text-slate-300">{children}</div>
    </section>
  )
}

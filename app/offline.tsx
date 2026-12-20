import { PublicShell } from '@/components/shell/PublicShell'
import { SiteFooter } from '@/components/site-footer'
import { Button } from '@/components/ui/button'

export default function OfflinePage() {
  return (
    <PublicShell title="Offline — Gemini Nexus" showChat={false}>
      <section className="max-w-[1200px] mx-auto p-6 pt-24 bg-[var(--gn-bg)] min-h-screen">
        <div className="mx-auto max-w-[60ch] text-[var(--gn-ink)] leading-relaxed text-center">

          <div className="rounded-2xl bg-[var(--gn-bg)]/50 p-8 border border-[var(--gn-border)]/50">
            <div className="size-32 rounded-full bg-[var(--gn-bg)] border border-[var(--gn-border)]/50 flex items-center justify-center mb-6">
              <svg className="size-16 text-[var(--gn-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 16V8a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8"></path>
                <circle cx="3" cy="3" r="1"></circle>
                <circle cx="21" cy="3" r="1"></circle>
                <circle cx="3" cy="21" r="1"></circle>
                <circle cx="21" cy="21" r="1"></circle>
              </svg>
            </div>

            <h1 className="text-5xl md:text-6xl lg:text-7xl font-display font-bold tracking-tight mb-6">
              You're Offline
            </h1>

            <p className="text-lg mb-8 text-[var(--gn-muted)]">
              Check your internet connection and refresh the page to continue using Gemini Nexus.
            </p>

            <Button
              className="rounded-lg bg-[var(--gn-accent)] px-8 py-3 text-sm font-bold text-[var(--gn-bg)] hover:bg-[var(--gn-bg)]/90 transition-colors w-full"
              onClick={() => window.location.reload()}
            >
              Refresh
            </Button>
          </div>

        </div>

        <SiteFooter />
      </section>
    </PublicShell>
  )
}

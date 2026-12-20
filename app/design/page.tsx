/* Design system page - noindex, tokens reference */
import { PublicShell } from '@/components/shell/PublicShell'
import { SiteFooter } from '@/components/site-footer'

export default function DesignPage() {
  return (
    <PublicShell title="Design System" showChat={false} showStartBrief={false}>
      <section className="max-w-[1200px] mx-auto p-6 pt-24 bg-[var(--gn-bg)] min-h-screen">
        <div className="mx-auto max-w-[60ch] text-[var(--gn-ink)] leading-relaxed">

          {/* Color Tokens */}
          <div className="mb-12">
            <h2 className="text-3xl font-display font-bold tracking-tight mb-6">Color Tokens</h2>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <div className="p-4 rounded-lg bg-[var(--gn-bg)] border border-[var(--gn-border)]/50">
                <div className="w-12 h-12 rounded-md bg-[var(--gn-bg)] mb-3"></div>
                <p className="text-sm text-[var(--gn-muted)]">--gn-bg: #060b14</p>
              </div>
              <div className="p-4 rounded-lg bg-[var(--gn-bg-elevated)] border border-[var(--gn-border)]/50">
                <div className="w-12 h-12 rounded-md bg-[var(--gn-bg-elevated)] mb-3"></div>
                <p className="text-sm text-[var(--gn-muted)]">--gn-bg-elevated: #0a0f1c</p>
              </div>
              <div className="p-4 rounded-lg bg-[var(--gn-border)] border border-[var(--gn-border)]/50">
                <div className="w-12 h-12 rounded-md bg-[var(--gn-border)] mb-3"></div>
                <p className="text-sm text-[var(--gn-muted)]">--gn-border: var(--line)</p>
              </div>
              <div className="p-4 rounded-lg bg-[var(--gn-ink)] border border-[var(--gn-border)]/50">
                <div className="w-12 h-12 rounded-md bg-[var(--gn-ink)] mb-3"></div>
                <p className="text-sm text-[var(--gn-muted)]">--gn-ink: #f8fafc</p>
              </div>
              <div className="p-4 rounded-lg bg-[var(--gn-muted)] border border-[var(--gn-border)]/50">
                <div className="w-12 h-12 rounded-md bg-[var(--gn-muted)] mb-3"></div>
                <p className="text-sm text-[var(--gn-muted)]">--gn-muted: #93a4bc</p>
              </div>
              <div className="p-4 rounded-lg bg-[var(--gn-accent)] border border-[var(--gn-border)]/50">
                <div className="w-12 h-12 rounded-md bg-[var(--gn-accent)] mb-3"></div>
                <p className="text-sm text-[var(--gn-muted)]">--gn-accent: #22d3ee</p>
              </div>
            </div>
          </div>

          {/* Spacing Scale */}
          <div className="mb-12">
            <h2 className="text-3xl font-display font-bold tracking-tight mb-6">Spacing Scale (8px base)</h2>
            <div className="grid grid-cols-8 gap-2">
              {[1, 2, 3, 4, 6, 8, 12].map((space) => (
                <div key={space} className="h-6 rounded-md bg-[var(--gn-bg)]"></div>
              ))}
              {/* Labels below */}
              <div className="col-span-8 grid grid-cols-8 gap-2 mt-2 text-xs text-[var(--gn-muted)]">
                {[1, 2, 3, 4, 6, 8, 12].map((space) => (
                  <div key={space} className="justify-center">--space-{space}</div>
                ))}
              </div>
            </div>
          </div>

          {/* Radius */}
          <div className="mb-12">
            <h2 className="text-3xl font-display font-bold tracking-tight mb-6">Border Radius</h2>
            <div className="grid grid-cols-6 gap-2">
              <div className="h-6 rounded-sm bg-[var(--gn-bg)]"></div>
              <div className="h-6 rounded-md bg-[var(--gn-bg)]"></div>
              <div className="h-6 rounded-lg bg-[var(--gn-bg)]"></div>
              <div className="h-6 rounded-xl bg-[var(--gn-bg)]"></div>
              <div className="h-6 rounded-2xl bg-[var(--gn-bg)]"></div>
              <div className="h-6 rounded-3xl bg-[var(--gn-bg)]"></div>
            </div>
          </div>

          {/* Grid System */}
          <div className="mb-12">
            <h2 className="text-3xl font-display font-bold tracking-tight mb-6">Column Grid</h2>
            <p className="text-[var(--gn-muted)] mb-4">4/8/12 column grid, max width 1200px, 60ch text</p>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((col) => (
                <div key={col} className="p-2 bg-[var(--gn-bg-elevated)] rounded-md text-center text-[var(--gn-muted)]">
                  <div className="h-12 rounded-md bg-[var(--gn-bg)] mx-auto my-2"></div>
                  <span className="text-xs">{col} col</span>
                </div>
              ))}
            </div>
          </div>

          {/* Fonts */}
          <div className="mb-12">
            <h2 className="text-3xl font-display font-bold tracking-tight mb-6">Fonts</h2>
            <p className="text-[var(--gn-muted)] mb-6">Space Grotesk (headings) + IBM Plex Sans (body) + IBM Plex Mono (numbers)</p>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <h3 className="font-space-grotesk text-2xl font-bold">Space Grotesk</h3>
                <p className="text-[var(--gn-muted)] mt-2">400, 500, 600, 700</p>
              </div>
              <div>
                <h3 className="font-ibm-plex-sans text-base">IBM Plex Sans</h3>
                <p className="text-[var(--gn-muted)] mt-2">400, 500</p>
              </div>
              <div>
                <h3 className="font-ibm-plex-monospace text-base">IBM Plex Mono</h3>
                <p className="text-[var(--gn-muted)] mt-2">400</p>
              </div>
            </div>
          </div>

          {/* Component Gallery */}
          <div className="mb-12">
            <h2 className="text-3xl font-display font-bold tracking-tight mb-6">Component Gallery</h2>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              {/* Button */}
              <div className="p-4 rounded-lg bg-[var(--gn-bg)] border border-[var(--gn-border)]/50 hover:bg-[var(--gn-bg)/80] transition-colors">
                <h3 className="font-medium text-[var(--gn-ink)] mb-2">Button</h3>
                <p className="text-[var(--gn-muted)] text-xs">Primary, secondary, ghost, danger</p>
              </div>
              {/* Card */}
              <div className="p-4 rounded-lg bg-[var(--gn-bg)] border border-[var(--gn-border)]/50 hover:bg-[var(--gn-bg)/80] transition-colors">
                <h3 className="font-medium text-[var(--gn-ink)] mb-2">Card</h3>
                <p className="text-[var(--gn-muted)] text-xs">Elevated, flat</p>
              </div>
              {/* Badge */}
              <div className="p-4 rounded-lg bg-[var(--gn-bg)] border border-[var(--gn-border)]/50 hover:bg-[var(--gn-bg)/80] transition-colors">
                <h3 className="font-medium text-[var(--gn-ink)] mb-2">Badge</h3>
                <p className="text-[var(--gn-muted)] text-xs">Status, count</p>
              </div>
              {/* Input */}
              <div className="p-4 rounded-lg bg-[var(--gn-bg)] border border-[var(--gn-border)]/50 hover:bg-[var(--gn-bg)/80] transition-colors">
                <h3 className="font-medium text-[var(--gn-ink)] mb-2">Input</h3>
                <p className="text-[var(--gn-muted)] text-xs">Text, email, textarea</p>
              </div>
              {/* Table */}
              <div className="p-4 rounded-lg bg-[var(--gn-bg)] border border-[var(--gn-border)]/50 hover:bg-[var(--gn-bg)/80] transition-colors">
                <h3 className="font-medium text-[var(--gn-ink)] mb-2">Table</h3>
                <p className="text-[var(--gn-muted)] text-xs">Desktop & mobile</p>
              </div>
              {/* Timeline */}
              <div className="p-4 rounded-lg bg-[var(--gn-bg)] border border-[var(--gn-border)]/50 hover:bg-[var(--gn-bg)/80] transition-colors">
                <h3 className="font-medium text-[var(--gn-ink)] mb-2">Timeline</h3>
                <p className="text-[var(--gn-muted)] text-xs">Step tracking</p>
              </div>
              {/* Empty State */}
              <div className="p-4 rounded-lg bg-[var(--gn-bg)] border border-[var(--gn-border)]/50 hover:bg-[var(--gn-bg)/80] transition-colors">
                <h3 className="font-medium text-[var(--gn-ink)] mb-2">Empty State</h3>
                <p className="text-[var(--gn-muted)] text-xs">No data</p>
              </div>
            </div>
          </div>

        </div>
      </section>
      <SiteFooter />
    </PublicShell>
  )
}
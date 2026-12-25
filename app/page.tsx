import { SessionLanding } from '@/components/session-landing'
import './globals.css'

export default function Page() {
  return (
    <main className="landing-root relative min-h-screen overflow-x-clip bg-landing-bg font-sans text-landing-ink antialiased">
      <SessionLanding />
      <section className="max-w-7xl mx-auto px-4 py-12">
        <h1 className="landing-brand-gradient text-3xl sm:text-4xl font-bold text-center mb-6">
          Gemini Nexus
        </h1>
        <p className="landing-text-gradient text-lg sm:text-xl text-center mb-12 max-w-2xl mx-auto">
          High-trust operations network in Ghana for research coaching, presentations, and technical debugging.
          Instant GHS quotes, zero exposed phone numbers, and anonymized specialist routing.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-2xl">
          <div
            className="landing-lane border border-landing-line rounded-xl p-6 hover:border-landing-cyan/50 hover:shadow-lg transition-colors"
          >
            <div className="flex items-start gap-3">
              <div className="size-6 rounded bg-landing-cyan/10 flex-shrink-0">
                <svg
                  className="size-5.5 fill-landing-cyan"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M12 2L2 7l10 5 10-5-10-5z" />
                </svg>
              </div>
              <div>
                <h3 className="font-semibold text-landing-ink">Research Coaching</h3>
                <p className="text-landing-muted text-sm">
                  Personalized research support with anonymized briefs and GHS quotes.
                </p>
              </div>
            </div>
          </div>

          <div
            className="landing-lane border border-landing-line rounded-xl p-6 hover:border-landing-cyan/50 hover:shadow-lg transition-colors"
          >
            <div className="flex items-start gap-3">
              <div className="size-6 rounded bg-landing-cyan/10 flex-shrink-0">
                <svg
                  className="size-5.5 fill-landing-cyan"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M12 2L2 7l10 5 10-5-10-5z" />
                </svg>
              </div>
              <div>
                <h3 className="font-semibold text-landing-ink">Presentations</h3>
                <p className="text-landing-muted text-sm">
                  Visual storytelling, slide decks, and citation formatting.
                </p>
              </div>
            </div>
          </div>

          <div
            className="landing-lane border border-landing-line rounded-xl p-6 hover:border-landing-cyan/50 hover:shadow-lg transition-colors"
          >
            <div className="flex items-start gap-3">
              <div className="size-6 rounded bg-landing-cyan/10 flex-shrink-0">
                <svg
                  className="size-5.5 fill-landing-cyan"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M12 2L2 7l10 5 10-5-10-5z" />
                </svg>
              </div>
              <div>
                <h3 className="font-semibold text-landing-ink">Technical Debugging</h3>
                <p className="text-landing-muted text-sm">
                  Code architecture reviews and system diagnostics.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 border-t border-landing-line pt-12 text-center">
          <button
            className="landing-urgency inline-block rounded-full px-8 py-3 text-lg font-semibold text-landing-cyan bg-landing-surface transition-colors hover:bg-landing-cyan/10"
          >
            Start a Brief
          </button>
        </div>
      </section>

      <div
        role="status"
        aria-live="polite"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
        className="pointer-events-none fixed bottom-6 left-1/2 z-[90] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full border border-landing-cyan/30 bg-landing-surface/95 px-4 py-2 font-mono text-xs text-landing-cyan shadow-2xl shadow-black/40 backdrop-blur-md transition duration-200"
      >
        Sample toast message area
      </div>
    </main>
  )
}
import { PublicShell } from '@/components/shell/PublicShell'
import { SiteFooter } from '@/components/site-footer'

type AcademicLane = {
  id: string
  title: string
  subtitle: string
  categories: {
    id: string
    title: string
    unit: string
    lowRate: number
    highRate: number
  }[]
  deadlineOptions: {
    value: string
    short: string
    detail: string
    multiplier: number
    badge?: string
  }[]
}

// Static lane data (matches pricing.ts defaults)
const academicLane: AcademicLane = {
  id: 'academic',
  title: 'Academic & Research',
  subtitle: 'Essays, case studies, reports, editing and structured writing',
  categories: [
    { id: 'proofreading', title: 'Proofreading and Formatting', unit: 'pages', lowRate: 8, highRate: 14 },
    { id: 'code-debugging', title: 'Code Debugging and Architecture Review', unit: 'hours', lowRate: 35, highRate: 55 },
    { id: 'data-analysis', title: 'Data Analysis Walkthrough', unit: 'hours', lowRate: 30, highRate: 48 },
    { id: 'study-guides', title: 'Study Guide Preparation', unit: 'modules', lowRate: 18, highRate: 30 },
  ],
  deadlineOptions: [
    { value: 'Early booking, more than 72 hours', short: '>72h', detail: 'Ten percent less', multiplier: 0.9, badge: 'Early booking saving' },
    { value: 'Standard', short: '3-5d', detail: 'Standard rate', multiplier: 1 },
    { value: '48 hours', short: '48h', detail: 'Ten percent more', multiplier: 1.1 },
    { value: 'Priority, 24 hours', short: '24h', detail: 'Twenty-five percent more', multiplier: 1.25 },
    { value: 'Emergency, under 6 hours', short: '<6h', detail: 'Fifty percent more', multiplier: 1.5, badge: 'Emergency surcharge' },
  ],
}

export default function AcademicLanePage() {
  return (
    <PublicShell title="Academic & Research | Gemini Nexus" showChat={true} showStartBrief={true}>
      <section className="max-w-[1200px] mx-auto p-6 pt-24 bg-[var(--gn-bg)] min-h-screen">
        <div className="mx-auto max-w-[60ch] text-[var(--gn-ink)] leading-relaxed">

          <h1 className="text-5xl md:text-6xl lg:text-7xl font-display font-bold tracking-tight mb-6">
            Academic &amp; Research Support
          </h1>

          <p className="text-lg md:text-xl text-[var(--gn-muted)] mb-8">
            Essays, case studies, reports, editing and structured writing. Get a custom GHS quote in minutes.
          </p>

          {/* Quote Estimator */}
          <div className="rounded-2xl bg-[var(--gn-bg)]/50 border border-[var(--gn-border)]/50 p-6 mb-12 transition-colors hover:bg-[var(--gn-bg)/80]">
            <h2 className="font-display text-xl font-bold text-[var(--gn-ink)] mb-4">Get a Quote</h2>
            <p className="text-[var(--gn-muted)] mb-6">Select your scope below to see a GHS estimate</p>

            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              <div>
                <label className="text-[var(--gn-muted)] uppercase text-sm font-medium mb-2 block">Service Type</label>
                <select className="w-full rounded-2xl border border-[rgba(var(--gn-accent)/0.14)] bg-[var(--gn-bg)/50] p-3 text-[var(--gn-ink)] focus:border-[var(--gn-accent)] focus:ring-2 focus:ring-[var(--gn-accent)/20]">
                  {[
                    { id: 'proofreading', title: 'Proofreading and Formatting' },
                    { id: 'code-debugging', title: 'Code Debugging and Architecture Review' },
                    { id: 'data-analysis', title: 'Data Analysis Walkthrough' },
                    { id: 'study-guides', title: 'Study Guide Preparation' },
                  ].map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[var(--gn-muted)] uppercase text-sm font-medium mb-2 block">Academic Level</label>
                <select className="w-full rounded-2xl border border-[rgba(var(--gn-accent)/0.14)] bg-[var(--gn-bg)/50] p-3 text-[var(--gn-ink)] focus:border-[var(--gn-accent)] focus:ring-2 focus:ring-[var(--gn-accent)/20]">
                  <option value="Diploma">Diploma</option>
                  <option value="Undergraduate">Undergraduate</option>
                  <option value="Masters">Masters</option>
                  <option value="Doctoral">Doctoral</option>
                </select>
              </div>

              <div>
                <label className="text-[var(--gn-muted)] uppercase text-sm font-medium mb-2 block">Volume</label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={6}
                  className="w-full rounded-2xl border border-[rgba(var(--gn-accent)/0.14)] bg-[var(--gn-bg)/50] p-3 text-[var(--gn-ink)] focus:border-[var(--gn-accent)] focus:ring-2 focus:ring-[var(--gn-accent)/20]"
                />
              </div>

              <div>
                <label className="text-[var(--gn-muted)] uppercase text-sm font-medium mb-2 block">Deadline</label>
                <select className="w-full rounded-2xl border border-[rgba(var(--gn-accent)/0.14)] bg-[var(--gn-bg)/50] p-3 text-[var(--gn-ink)] focus:border-[var(--gn-accent)] focus:ring-2 focus:ring-[var(--gn-accent)/20]">
                  <option value="Early booking, more than 72 hours">Early booking, more than 72 hours</option>
                  <option value="Standard">Standard</option>
                  <option value="48 hours">48 hours</option>
                  <option value="Priority, 24 hours">Priority, 24 hours</option>
                  <option value="Emergency, under 6 hours">Emergency, under 6 hours</option>
                </select>
              </div>
            </div>

            <div className="mt-4">
              <button
                className="w-full rounded-lg bg-[var(--gn-accent)] px-6 py-3 text-sm font-bold text-[var(--gn-bg)] hover:bg-[var(--gn-bg)]/90 transition-colors"
              >
                Calculate Quote
              </button>
            </div>
          </div>

          {/* Category Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
            {academicLane.categories.map((category) => (
              <div
                key={category.id}
                className="rounded-2xl bg-[var(--gn-bg)] border border-[var(--gn-border)]/50 p-6 hover:bg-[var(--gn-bg)/80] transition-colors"
              >
                <div className="flex items-start gap-4">
                  <div className="size-12 rounded-full bg-[var(--gn-bg)] border border-[var(--gn-border)]/50 flex items-center justify-center">
                    <svg className="size-6 text-[var(--gn-accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
                      <circle cx="3" cy="3" r="1"/>
                      <circle cx="21" cy="3" r="1"/>
                      <circle cx="3" cy="21" r="1"/>
                      <circle cx="21" cy="21" r="1"/>
                    </svg>
                  </div>
                  <div>
                    <h3 className="font-display text-xl font-bold text-[var(--gn-ink)] mb-1">{category.title}</h3>
                    <p className="text-sm text-[var(--gn-muted)]">
                      GHS {category.lowRate}-{category.highRate}/{category.unit}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Deadline Options */}
          <div className="grid grid-cols-2 gap-4 mb-12">
            {academicLane.deadlineOptions.map((deadline) => (
              <div
                key={deadline.value}
                className="p-3 rounded-lg bg-[var(--gn-bg)]/50 border border-[var(--gn-border)]/50 hover:bg-[var(--gn-bg)/80] transition-colors text-center"
              >
                <p className="font-medium text-[var(--gn-ink)]">{deadline.short}</p>
                <p className="text-xs text-[var(--gn-muted)]">{deadline.detail}</p>
                {deadline.badge && (
                  <p className="text-xs font-bold bg-[var(--gn-accent)/10] text-[var(--gn-accent)] inline-block mt-1 px-2 py-0.5 rounded">{deadline.badge}</p>
                )}
              </div>
            ))}
          </div>

          {/* CTA */}
          <div className="rounded-2xl bg-[var(--gn-bg)]/50 p-8 mt-12 border border-[var(--gn-border)]/50 transition-colors hover:bg-[var(--gn-bg)/80] text-center">
            <h3 className="font-display text-2xl font-bold text-[var(--gn-ink)] mb-4">
              Ready to start? Get your GHS quote now.
            </h3>
            <p className="text-[var(--gn-muted)] mb-6">
              Payment after accepting the quote. 2 revisions included. Files deleted after 7 days.
            </p>
            <button
              className="w-full rounded-lg bg-[var(--gn-accent)] px-8 py-3 text-sm font-bold text-[var(--gn-bg)] hover:bg-[var(--gn-bg)]/90 transition-colors"
            >
              Get Quote
            </button>
          </div>

        </div>
      </section>
      <SiteFooter />
    </PublicShell>
  )
}
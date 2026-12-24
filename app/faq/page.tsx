import { PageShell } from '@/components/page-shell'

export const metadata = { title: 'FAQ | Gemini Nexus' }

const faqs = [
  { q: 'How do I start?', a: 'Send a brief with the details we need to price your work.' },
  { q: 'How much does it cost?', a: 'The price depends on the service, size, and deadline.' },
  { q: 'Is a quote free?', a: 'Yes, sending a brief and getting a quote are free.' },
  { q: 'How long will it take?', a: 'We confirm your turnaround with the quote.' },
  { q: 'How do I check my ticket?', a: 'Enter your ticket number on the Track a ticket page.' },
  {
    q: 'Privacy & anonymized routing',
    a: 'No phone numbers are collected or exposed. Files auto-delete 7 days after delivery.',
  },
  {
    q: 'Paystack & MoMo payments',
    a: 'Quotes are confirmed before payment. Supports MTN MoMo, Telecel Cash, AT Money, and cards.',
  },
  {
    q: 'Revisions & rush slots',
    a: 'Includes 2 revisions in scope. Soon adds +25%; Rush (<12 hrs) adds +50%.',
  },
  {
    q: 'Campus referrals (?ref=)',
    a: 'Referral codes persist in localStorage to credit campus connectors without changing your quote.',
  },
]

export default function FaqPage() {
  return (
    <PageShell title="FAQ" subtitle="Quick answers about briefs, prices, and tickets.">
      <div className="flex flex-col gap-3">
        {faqs.map((faq) => (
          <details key={faq.q} className="rounded-xl border border-white/10 bg-white/[.04] p-4 open:bg-white/[.06]">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold text-white [&::-webkit-details-marker]:hidden">
              {faq.q}<span aria-hidden="true" className="text-cyan-200">+</span>
            </summary>
            <p className="pb-2 text-base leading-relaxed text-slate-300">{faq.a}</p>
          </details>
        ))}
      </div>
    </PageShell>
  )
}

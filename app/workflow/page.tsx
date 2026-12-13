import { ClipboardList, BadgeCheck, CreditCard } from 'lucide-react'
import { PageShell } from '@/components/page-shell'

export const metadata = { title: 'How it works | Gemini Nexus' }

const steps = [
  { label: 'Tell us what you need', icon: ClipboardList },
  { label: 'Get a quote', icon: BadgeCheck },
  { label: 'Pay & start', icon: CreditCard },
]

export default function WorkflowPage() {
  return (
    <PageShell title="How it works" subtitle="Three steps from brief to start.">
      <ol className="flex flex-col gap-3">
        {steps.map(({ label, icon: Icon }, index) => (
          <li key={label} className="flex min-h-16 items-center gap-4 rounded-xl border border-white/10 bg-white/[.04] px-4 py-3">
            <Icon className="size-5 shrink-0 text-cyan-200" aria-hidden="true" />
            <span className="flex-1 text-base font-semibold text-white">{label}</span>
            <span aria-hidden="true" className="text-sm text-slate-500">{index + 1}</span>
          </li>
        ))}
      </ol>
    </PageShell>
  )
}

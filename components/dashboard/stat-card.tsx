import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

type Tone = 'cyan' | 'emerald' | 'amber' | 'violet' | 'rose' | 'sky'

const tones: Record<Tone, { icon: string; glow: string; pill: string }> = {
  cyan: { icon: 'border-[rgba(0,240,255,0.22)] bg-[#00F0FF]/10 text-[#00F0FF]', glow: 'bg-[#00F0FF]/10', pill: 'border-[rgba(0,240,255,0.22)] bg-[#00F0FF]/10 text-[#67F5FF]' },
  emerald: { icon: 'border-emerald-300/25 bg-emerald-300/10 text-emerald-200', glow: 'bg-emerald-300/10', pill: 'border-emerald-300/25 bg-emerald-300/10 text-emerald-200' },
  amber: { icon: 'border-amber-300/25 bg-amber-300/10 text-amber-200', glow: 'bg-amber-300/10', pill: 'border-amber-300/25 bg-amber-300/10 text-amber-200' },
  violet: { icon: 'border-violet-300/25 bg-violet-300/10 text-violet-200', glow: 'bg-violet-300/10', pill: 'border-violet-300/25 bg-violet-300/10 text-violet-200' },
  rose: { icon: 'border-rose-300/25 bg-rose-300/10 text-rose-200', glow: 'bg-rose-300/10', pill: 'border-rose-300/25 bg-rose-300/10 text-rose-200' },
  sky: { icon: 'border-sky-300/25 bg-sky-300/10 text-sky-200', glow: 'bg-sky-300/10', pill: 'border-sky-300/25 bg-sky-300/10 text-sky-200' },
}

type StatCardProps = {
  label: string
  value: ReactNode
  hint?: string
  icon: LucideIcon
  tone?: Tone
  /** Optional short status pill, e.g. "cleared" or "pending". */
  pill?: string
  foot?: ReactNode
}

/** Compact KPI tile that follows the Gemini Nexus glass + neon system. */
export function StatCard({ label, value, hint, icon: Icon, tone = 'cyan', pill, foot }: StatCardProps) {
  const t = tones[tone]
  return (
    <article className="group relative overflow-hidden rounded-2xl border border-[#1B2A40] bg-[#0A0F1C]/80 p-5 transition duration-300 hover:-translate-y-0.5 hover:border-[#00F0FF]/30 hover:shadow-[0_18px_50px_-30px_rgba(0,240,255,0.5)]">
      <div className={`pointer-events-none absolute -right-10 -top-10 size-32 rounded-full blur-3xl ${t.glow}`} aria-hidden="true" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className={`flex size-9 items-center justify-center rounded-xl border ${t.icon}`}><Icon className="size-4" /></span>
          <span className="text-xs font-semibold text-[#94A3B8]">{label}</span>
        </div>
        {pill && <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[.1em] ${t.pill}`}>{pill}</span>}
      </div>
      <p className="relative mt-4 text-2xl font-bold tracking-[-.03em] text-[#F8FAFC]">{value}</p>
      {hint && <p className="relative mt-1 text-[11px] leading-4 text-[#64748B]">{hint}</p>}
      {foot && <div className="relative mt-3 border-t border-[#1B2A40] pt-3">{foot}</div>}
    </article>
  )
}

export default StatCard

import { ChevronDown, ShieldCheck } from 'lucide-react'

/** Pure-CSS placeholder cards — no external images or client data. */
export function ProofSamples() {
  return (
    <details className="portal-glass mt-6 rounded-2xl">
      <summary className="portal-focus flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 rounded-2xl p-5 text-sm font-semibold text-[#C9DFE8] [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2"><ShieldCheck className="size-4 text-[var(--c4)]" /> Proof and samples <span className="rounded-full border border-[rgba(120,208,237,0.22)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[.12em] text-[#C9DFE8]">Anonymized</span></span>
        <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-[.14em] text-[var(--c4)]">View samples <ChevronDown className="size-3.5" /></span>
      </summary>
      <div className="grid gap-3 border-t border-[rgba(120,208,237,0.22)] p-5 sm:grid-cols-3">
        <article className="rounded-xl border border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/75 p-4">
          <div role="img" aria-label="Stylized code architecture diagram" className="h-24 rounded-lg border border-[var(--c3)]/15 bg-[#0A3D4E] p-3">
            <div className="mx-auto h-4 w-16 rounded border border-[var(--c3)]/40 bg-[var(--c3)]/10" />
            <div className="mx-auto mt-1 h-px w-px bg-[var(--c3)]/50" />
            <div className="flex justify-center gap-3">
              <div className="h-6 w-10 rounded border border-[var(--c3)]/25 bg-[var(--c3)]/[.06]" />
              <div className="h-6 w-10 rounded border border-[var(--c3)]/25 bg-[var(--c3)]/[.06]" />
            </div>
            <div className="mt-2 space-y-1"><div className="h-1 w-3/4 rounded bg-[var(--c3)]/30" /><div className="h-1 w-1/2 rounded bg-[#94A3B8]/60" /></div>
          </div>
          <h3 className="mt-3 text-xs font-bold text-[var(--ice)]">Code architecture</h3>
          <p className="mt-1 text-[10px] leading-4 text-[#C9DFE8]">Module map, review notes, comments · client details removed</p>
        </article>
        <article className="rounded-xl border border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/75 p-4">
          <div role="img" aria-label="Stylized research paper with citations" className="h-24 rounded-lg border border-[var(--c3)]/15 bg-[#0A3D4E] p-4">
            <div className="h-2 w-2/3 rounded bg-[var(--c3)]/40" />
            <div className="mt-3 space-y-1.5"><div className="h-1 w-full rounded bg-[#94A3B8]/60" /><div className="h-1 w-11/12 rounded bg-[#94A3B8]/60" /><div className="h-1 w-4/5 rounded bg-[#94A3B8]/60" /></div>
            <div className="mt-3 flex gap-1.5"><span className="h-3 w-8 rounded-sm border border-[var(--c3)]/25 bg-[var(--c3)]/10" /><span className="h-3 w-8 rounded-sm border border-[var(--c3)]/25 bg-[var(--c3)]/10" /></div>
          </div>
          <h3 className="mt-3 text-xs font-bold text-[var(--ice)]">Research paper</h3>
          <p className="mt-1 text-[10px] leading-4 text-[#C9DFE8]">Structure, citation styles, formatting · names removed</p>
        </article>
        <article className="rounded-xl border border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/75 p-4">
          <div role="img" aria-label="Stylized slide deck preview" className="grid h-24 grid-cols-3 items-center gap-2 rounded-lg border border-[var(--c3)]/15 bg-[#0A3D4E] p-3">
            {[0, 1, 2].map((index) => (
              <div key={index} className={`aspect-video rounded border border-[var(--c3)]/25 ${index === 1 ? 'bg-[var(--c3)]/[.12]' : 'bg-white/[.03]'}`}>
                <div className="m-1.5 h-1 w-2/3 rounded bg-[var(--c3)]/40" />
                <div className="m-1.5 h-1 w-1/2 rounded bg-[#94A3B8]/50" />
              </div>
            ))}
          </div>
          <h3 className="mt-3 text-xs font-bold text-[var(--ice)]">Slide deck</h3>
          <p className="mt-1 text-[10px] leading-4 text-[#C9DFE8]">Narrative flow, speaker notes, visual hierarchy · anonymized</p>
        </article>
      </div>
      <p className="border-t border-[rgba(120,208,237,0.22)] px-5 py-3 text-[10px] leading-4 text-[#C9DFE8]">Illustrative placeholders only. Samples are anonymized and drawn in CSS — no third-party images or uploads.</p>
    </details>
  )
}

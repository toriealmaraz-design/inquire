'use client'

import { useEffect, useState } from 'react'
import { MessageCircle, Star } from 'lucide-react'
import { AnimatedHeading } from '@/components/visual/animated-heading'
import { previewText } from '@/lib/text'

type Testimonial = { id: number; name: string; role: string | null; rating: number; body: string }

/** Public, approved client feedback from the existing testimonials API. */
export function TestimonialStrip() {
  const [items, setItems] = useState<Testimonial[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let live = true
    fetch('/api/testimonials')
      .then((response) => (response.ok ? response.json() : []))
      .then((rows) => { if (live && Array.isArray(rows)) setItems(rows.slice(0, 3)) })
      .catch(() => {})
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [])

  if (loading) {
    return (
      <section aria-label="Loading client feedback" className="mx-auto max-w-[1120px] px-5 py-14 lg:px-8 lg:py-20">
        <div className="h-3 w-28 animate-pulse rounded-full bg-cyan-300/20" />
        <div className="mt-3 h-8 w-64 animate-pulse rounded-xl bg-white/10" />
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {[0, 1, 2].map((key) => <div key={key} className="h-44 animate-pulse rounded-2xl border border-white/5 bg-white/[.03]" />)}
        </div>
      </section>
    )
  }

  if (items.length === 0) {
    return (
      <section aria-labelledby="client-words" className="mx-auto max-w-[1120px] px-5 py-14 lg:px-8 lg:py-20">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-300">From our clients</p>
        <AnimatedHeading as="h2" id="client-words" style={{ justifyContent: 'flex-start' }} className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">Good work, said plainly.</AnimatedHeading>
        <div className="portal-glass mt-8 flex flex-wrap items-center justify-between gap-6 rounded-2xl p-5 lg:p-6">
          <p className="max-w-[60ch] text-base leading-[1.65] text-[#94A3B8]">No public reviews yet. If we have delivered your brief, you can share how it went — feedback is reviewed before it appears here.</p>
          <a href="/feedback" className="portal-focus inline-flex min-h-11 items-center gap-2 rounded-xl border border-cyan-300/40 bg-cyan-300/10 px-4 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-300/20"><MessageCircle className="size-4" /> Share feedback</a>
        </div>
      </section>
    )
  }

  return (
    <section aria-labelledby="client-words" className="mx-auto max-w-[1120px] px-5 py-14 lg:px-8 lg:py-20">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-300">From our clients</p>
      <AnimatedHeading as="h2" id="client-words" style={{ justifyContent: 'flex-start' }} className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">Good work, said plainly.</AnimatedHeading>
      <div className="mt-8 grid gap-6 md:grid-cols-3">
        {items.map((item) => (
          <figure key={item.id} className="portal-glass portal-glass-hover flex h-full flex-col rounded-2xl p-5 lg:p-6">
            <div className="flex gap-2" aria-label={`${item.rating} out of 5 stars`}>
              {Array.from({ length: 5 }, (_, index) => <Star key={index} className={`size-3.5 ${index < item.rating ? 'fill-cyan-300 text-cyan-300' : 'text-slate-600'}`} />)}
            </div>
            <blockquote className="mt-4 flex-1 text-base leading-[1.65] text-slate-300" title={item.body}>“{previewText(item.body, 220)}”</blockquote>
            <figcaption className="mt-4 border-t border-white/10 pt-4 text-xs text-[#94A3B8]">
              <strong className="block font-bold text-white">{item.name}</strong>
              {item.role && <span>{item.role}</span>}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  )
}

export default TestimonialStrip

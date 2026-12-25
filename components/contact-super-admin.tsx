'use client'
import { AnimatedHeading } from '@/components/visual/animated-heading'

import { MessageCircle, ShieldCheck } from 'lucide-react'

const glass = 'border border-white/15 bg-white/[0.075] shadow-2xl shadow-black/20 backdrop-blur-2xl'

/** Admins only: reach the super admin through Live Chat (no personal contact details are shown). */
export function ContactSuperAdmin() {
  return (
    <div className={`${glass} rounded-3xl p-5 sm:p-6`}>
      <AnimatedHeading as="h2" className="flex items-center gap-2 font-bold"><ShieldCheck className="size-4 text-cyan-300" /> Contact the super admin</AnimatedHeading>
      <p className="mt-1 text-xs text-slate-500">For urgent issues, message the super admin in Live Chat. No personal contact details are displayed here.</p>
      <a href="/chat" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-500/15 px-4 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/25">
        <MessageCircle className="size-4" /> Chat with us
      </a>
    </div>
  )
}

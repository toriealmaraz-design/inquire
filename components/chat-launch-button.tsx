'use client'

import { usePathname } from 'next/navigation'
import { MessageCircle } from 'lucide-react'

const HIDDEN_PREFIXES = ['/dashboard', '/agent', '/auth', '/chat', '/complaints', '/onboarding']

/** Public pages: a consistent "Chat with us" entry into Live Chat (bottom-left, clear of the Nexa widget). */
export function ChatLaunchButton() {
  const pathname = usePathname() || ''
  if (HIDDEN_PREFIXES.some((p) => pathname.startsWith(p))) return null
  return (
    <a
      href="/chat"
      className="fixed bottom-4 left-4 z-40 inline-flex min-h-11 items-center gap-2 rounded-full bg-cyan-400 px-4 text-sm font-bold text-slate-950 shadow-lg shadow-black/40 transition hover:bg-cyan-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00F0FF]"
    >
      <MessageCircle className="size-4" /> Chat with us
    </a>
  )
}

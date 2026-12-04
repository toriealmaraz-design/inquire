'use client'

import { useEffect, useState } from 'react'
import { openCommandBar } from '@/components/command-bar'

const ghanaTime = () =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Accra',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date())

/** Small desktop-only time/menu control. Chat is in the header; no floating clock on mobile. */
export function NexusHud() {
  const [time, setTime] = useState('')

  useEffect(() => {
    setTime(ghanaTime())
    const timer = window.setInterval(() => setTime(ghanaTime()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className="fixed bottom-4 left-4 z-40 hidden sm:block">
      <button
        type="button"
        onClick={openCommandBar}
        aria-label="Open command menu"
        className="inline-flex min-h-[44px] items-center gap-3 rounded-[6px] border border-[#1B2A40] bg-[#0E1726] px-3 py-2 text-[12px] text-[#93A4BC] transition-colors hover:border-[#22D3EE] hover:text-[#E6EDF7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
      >
        <span className="font-mono text-[#E6EDF7]" style={{ fontFamily: 'var(--font-ibm-plex-mono), "IBM Plex Mono", ui-monospace, monospace' }}>{time || 'GMT'}</span>
        <span>Accra</span>
        <span className="border-l border-[#1B2A40] pl-3">Menu</span>
      </button>
    </div>
  )
}

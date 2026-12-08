'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Check, Copy, X } from 'lucide-react'
import { IN_APP_BROWSER_HINT, isInAppBrowser } from '@/lib/in-app-browser'

/**
 * Group 3: when a visitor arrives inside a TikTok/Instagram-style webview
 * on a conversion page (intake, tracking, chat), say so plainly and offer
 * copying the link for a full browser, where uploads/downloads work.
 */
export function BrowserHint() {
  const pathname = usePathname() || '/'
  const [visible, setVisible] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (pathname.startsWith('/track') || pathname.startsWith('/intake') || pathname.startsWith('/chat')) {
      setVisible(isInAppBrowser(navigator.userAgent))
    } else {
      setVisible(false)
    }
  }, [pathname])

  if (!visible || dismissed) return null

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  return (
    <div role="status" className="sticky top-0 z-40 border-b border-amber-300/30 bg-[#171106]/95 px-4 py-2 text-amber-100 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-xs leading-5">
        <span>{IN_APP_BROWSER_HINT}</span>
        <span className="flex items-center gap-2">
          <button type="button" onClick={copyLink} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-amber-300/40 px-3 font-bold text-amber-100 hover:bg-amber-300/10">
            {copied ? <><Check className="size-3.5" /> Link copied</> : <><Copy className="size-3.5" /> Copy this link</>}
          </button>
          <button type="button" onClick={() => setDismissed(true)} aria-label="Dismiss browser hint" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-amber-200/80 hover:text-amber-100">
            <X className="size-4" />
          </button>
        </span>
      </div>
    </div>
  )
}

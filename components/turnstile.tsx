'use client'

import { useEffect, useRef } from 'react'

/**
 * Cloudflare Turnstile widget (Group 4, free tier). Renders nothing until
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY is configured; the token is reported via
 * onToken and verified server-side (lib/turnstile.ts).
 */
export function TurnstileWidget({ onToken }: { onToken: (token: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || ''
  const callbackRef = useRef(onToken)
  callbackRef.current = onToken

  useEffect(() => {
    if (!siteKey || !ref.current) return
    const render = () => {
      const turnstile = (window as unknown as { turnstile?: { render: (el: HTMLElement, opts: Record<string, unknown>) => void; remove?: (el: HTMLElement) => void } }).turnstile
      if (!turnstile || !ref.current) return
      turnstile.render(ref.current, {
        sitekey: siteKey,
        callback: (token: string) => callbackRef.current(token),
        'error-callback': () => callbackRef.current(''),
        'expired-callback': () => callbackRef.current(''),
      })
    }
    if (document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]')) {
      render()
      return
    }
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js'
    script.async = true
    script.defer = true
    script.onload = render
    document.head.appendChild(script)
  }, [siteKey])

  if (!siteKey) return null
  return <div ref={ref} className="flex justify-center" aria-label="Bot check" />
}

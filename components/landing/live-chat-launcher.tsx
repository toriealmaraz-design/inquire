import Link from 'next/link'
import { MessageCircle } from 'lucide-react'

export function LiveChatLauncher() {
  return (
    <Link
      href="/chat"
      aria-label="Open in-app live chat"
      title="Live chat with the desk"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      className="fixed bottom-4 right-4 z-40 flex size-14 items-center justify-center rounded-full bg-landing-cyan text-landing-bg shadow-xl shadow-black/40 ring-1 ring-landing-cyan/40 transition hover:bg-landing-cyan/90 active:scale-95 sm:bottom-6 sm:right-6"
    >
      <MessageCircle className="size-6" aria-hidden="true" />
    </Link>
  )
}

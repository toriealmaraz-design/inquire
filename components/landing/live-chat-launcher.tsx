import Link from 'next/link'
import { MessageCircle } from 'lucide-react'

export function LiveChatLauncher() {
  return (
    <Link
      href="/chat"
      aria-label="Open in-app live chat"
      title="Live chat with the desk"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      className="fixed bottom-4 right-4 z-40 flex size-14 items-center justify-center rounded-full bg-gradient-to-br from-landing-cyan to-landing-blue text-landing-bg shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_16px_44px_-10px_rgba(52,184,229,0.80)] ring-1 ring-landing-cyan/50 transition duration-200 hover:brightness-110 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_20px_52px_-10px_rgba(52,184,229,0.95)] active:scale-95 sm:bottom-6 sm:right-6"
    >
      <MessageCircle className="size-6" aria-hidden="true" />
    </Link>
  )
}

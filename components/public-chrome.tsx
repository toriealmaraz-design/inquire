'use client'

import { usePathname } from 'next/navigation'
import { ChatLaunchButton } from '@/components/chat-launch-button'
import { CommandBar } from '@/components/command-bar'
import { NexusHud } from '@/components/nexus-hud'
import { BrowserHint } from '@/components/browser-hint'
import { DotRingCursor } from '@/components/visual/dot-ring-cursor'
import { PageTransition } from '@/components/visual/page-transition'
import { SoffitBackground } from '@/components/visual/soffit-background'

// The landing page ships its own header, launcher and command palette, so the
// app-wide public chrome steps aside there to keep that surface untouched.
export function PublicChrome() {
  const pathname = usePathname() || ''
  if (pathname === '/') return null
  return (
    <>
      <SoffitBackground />
      <BrowserHint />
      <ChatLaunchButton />
      <NexusHud />
      <CommandBar />
      <PageTransition />
      <DotRingCursor />
    </>
  )
}

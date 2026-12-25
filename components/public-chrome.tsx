'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { CommandBar } from '@/components/command-bar'
import { NexusHud } from '@/components/nexus-hud'
import { DotRingCursor } from '@/components/visual/dot-ring-cursor'
import { PageTransition } from '@/components/visual/page-transition'
import { SoffitBackground } from '@/components/visual/soffit-background'

// The landing page ships its own header, launcher and command palette, so the
// app-wide public chrome steps aside there to keep that surface untouched.
export function PublicChrome({
  chatLaunchButton,
  browserHint,
}: {
  chatLaunchButton: ReactNode
  browserHint: ReactNode
}) {
  const pathname = usePathname() || ''
  if (pathname === '/') return null
  return (
    <>
      <SoffitBackground />
      {browserHint}
      {chatLaunchButton}
      <NexusHud />
      <CommandBar />
      <PageTransition />
      <DotRingCursor />
    </>
  )
}

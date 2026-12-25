import type { Metadata } from 'next'
import { LandingPage } from '@/components/landing/landing-page'
import { SessionLanding } from '@/components/session-landing'
import './landing.css'

export const metadata: Metadata = {
  title: 'Gemini Nexus — Serious work. Right specialist.',
  description:
    'High-trust operations network in Ghana for research coaching, presentations, and technical debugging. Instant GHS quotes, zero exposed phone numbers, and anonymized specialist routing.',
  openGraph: {
    title: 'Gemini Nexus — Serious work. Right specialist.',
    description:
      'Instant GHS quotes, anonymized specialist routing, and live ticket tracking without group-chat spam.',
    type: 'website',
  },
}

export default function HomePage() {
  return (
    <>
      {/* Signed-in visitors are sent to their role dashboard once per browser session. */}
      <SessionLanding />
      <LandingPage />
    </>
  )
}

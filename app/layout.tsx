import type { Metadata, Viewport } from 'next'
import './globals.css'
import { ChatbotWidget } from '@/components/chatbot-widget'
import { ChatLaunchButton } from '@/components/chat-launch-button'
import { BrandingProvider } from '@/components/branding'
import { getBranding } from '@/lib/branding'
import { SoffitBackground } from '@/components/visual/soffit-background'
import { DotRingCursor } from '@/components/visual/dot-ring-cursor'
import { PageTransition } from '@/components/visual/page-transition'
import { CommandBar } from '@/components/command-bar'
import { GrowthTracker } from '@/components/growth-tracker'
import { BrowserHint } from '@/components/browser-hint'
import { FocusScroll } from '@/components/focus-scroll'
import { ScrollRestore } from '@/components/scroll-restore'
import { ToastProvider } from '@/components/toast'
import { NexusHud } from '@/components/nexus-hud'

const staticIcons: Metadata['icons'] = {
  icon: [
    { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
    { url: '/brand/favicon-32.png', type: 'image/png', sizes: '32x32' },
    { url: '/brand/favicon.png', type: 'image/png', sizes: '64x64' },
  ],
  apple: '/brand/apple-icon.png',
}

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://gemini-nexus.com').replace(/\/$/, '')
const siteDescription = 'Guidance-only academic and technical support in Ghana. Get a specialist, clear quote, and tracked ticket.'

export async function generateMetadata(): Promise<Metadata> {
  const { faviconUrl } = await getBranding()
  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: 'Gemini Nexus | Academic & Technical Solutions',
      template: '%s | Gemini Nexus',
    },
    description: siteDescription,
    applicationName: 'Gemini Nexus',
    keywords: ['academic support Ghana', 'research coaching', 'proofreading', 'presentation design', 'code debugging', 'technical consulting'],
    generator: 'v0.app',
    manifest: '/manifest.webmanifest',
    openGraph: {
      type: 'website',
      siteName: 'Gemini Nexus',
      title: 'Gemini Nexus | Academic & Technical Solutions',
      description: siteDescription,
      url: siteUrl,
      locale: 'en_GH',
      images: [{ url: '/brand/icon-512.png', width: 512, height: 512, alt: 'Gemini Nexus' }],
    },
    twitter: {
      card: 'summary',
      title: 'Gemini Nexus | Academic & Technical Solutions',
      description: siteDescription,
      images: ['/brand/icon-512.png'],
    },
    robots: { index: true, follow: true },
    // Use the uploaded favicon when the super admin has set one; otherwise the built-in icons.
    icons: faviconUrl ? { icon: faviconUrl, apple: faviconUrl } : staticIcons,
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'dark',
  themeColor: '#060B14',
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const { logoUrl } = await getBranding()
  return (
    <html lang="en">
      <body className="antialiased">
        {process.env.NODE_ENV === 'production' && (
          // Runs before any deferred chunk. Silences third-party log/info/debug
          // noise (Supabase realtime, PDF/wasm helpers) so production consoles
          // stay empty. console.error is intentionally left in place.
          <script
            dangerouslySetInnerHTML={{
              __html:
                "(function(){var c=window.console;if(!c)return;['log','info','debug'].forEach(function(k){c[k]=function(){}})})()",
            }}
          />
        )}
        <BrandingProvider logoUrl={logoUrl}>
          <ToastProvider>
          <SoffitBackground />
          <BrowserHint />
          <div className="relative z-10 min-h-screen">{children}</div>
          <FocusScroll />
          <ScrollRestore />
          <GrowthTracker />
          <ChatbotWidget />
          <ChatLaunchButton />
          <NexusHud />
          <CommandBar />
          <PageTransition />
          <DotRingCursor />
          </ToastProvider>
        </BrandingProvider>
      </body>
    </html>
  )
}

import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import './globals.css'
import { ChatbotWidget } from '@/components/chatbot-widget'
import { BrandingProvider } from '@/components/branding'
import { getBranding } from '@/lib/branding'
import { SoffitBackground } from '@/components/visual/soffit-background'
import { DotRingCursor } from '@/components/visual/dot-ring-cursor'
import { PageTransition } from '@/components/visual/page-transition'
import { CommandBar } from '@/components/command-bar'
import { NexusHud } from '@/components/nexus-hud'

const staticIcons: Metadata['icons'] = {
  icon: [
    { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
    { url: '/brand/favicon-32.png', type: 'image/png', sizes: '32x32' },
    { url: '/brand/favicon.png', type: 'image/png', sizes: '64x64' },
  ],
  apple: '/brand/apple-icon.png',
}

export async function generateMetadata(): Promise<Metadata> {
  const { faviconUrl } = await getBranding()
  return {
    title: 'Gemini Nexus | Academic & Technical Solutions',
    description: 'Precision academic reports, software development, web systems, and technical research solutions.',
    generator: 'v0.app',
    manifest: '/manifest.webmanifest',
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
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&family=Space+Grotesk:wght@400;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased bg-[#060B14] text-[#E6EDF7]" style={{ fontFamily: 'var(--font-ibm-plex-sans), "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif' }}>
        <BrandingProvider logoUrl={logoUrl}>
          <SoffitBackground />
          <div className="relative z-10 min-h-screen">{children}</div>
          <ChatbotWidget />
          <NexusHud />
          <CommandBar />
          <PageTransition />
          <DotRingCursor />
        </BrandingProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}

import { Analytics } from '@vercel/analytics/next'
import { IBM_Plex_Mono, IBM_Plex_Sans, Space_Grotesk } from 'next/font/google'
import type { Metadata, Viewport } from 'next'
import './globals.css'
import { ChatbotWidget } from '@/components/chatbot-widget'
import { BrandingProvider } from '@/components/branding'
import { getBranding } from '@/lib/branding'

const spaceGrotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-space-grotesk' })
const ibmPlexSans = IBM_Plex_Sans({ subsets: ['latin'], variable: '--font-ibm-plex-sans' })
const ibmPlexMono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-ibm-plex-mono' })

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
    manifest: '/manifest.webmanifest',
    // Use the uploaded favicon when the super admin has set one; otherwise the built-in icons.
    icons: faviconUrl ? { icon: faviconUrl, apple: faviconUrl } : staticIcons,
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light dark',
  themeColor: '#060B14',
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const { logoUrl } = await getBranding()
  return (
    <html lang="en" className={`${spaceGrotesk.variable} ${ibmPlexSans.variable} ${ibmPlexMono.variable} bg-ops-bg`}>
      <body className="antialiased">
        <BrandingProvider logoUrl={logoUrl}>
          {children}
          <ChatbotWidget />
        </BrandingProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}

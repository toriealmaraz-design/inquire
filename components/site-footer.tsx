import { BrandLogo } from '@/components/branding'

const nav = [
  { href: '/intake', label: 'Start a brief' },
  { href: '/track', label: 'Track a ticket' },
  { href: '/workflow', label: 'How it works' },
  { href: '/about', label: 'About' },
  { href: '/faq', label: 'Questions' },
  { href: '/feedback', label: 'Feedback' },
  { href: '/chat', label: 'Chat' },
]

const legal = [
  { href: '/terms', label: 'Terms of service' },
  { href: '/privacy', label: 'Privacy policy' },
]

/** Global site footer with links to info and legal pages. */
export function SiteFooter() {
  return (
    <footer className="border-t border-[#1B2A40] bg-[#060B14] text-[#E6EDF7]">
      <div className="mx-auto grid max-w-[1200px] gap-8 px-5 py-12 sm:grid-cols-2 lg:grid-cols-4 lg:px-8">
        <div className="sm:col-span-2 lg:col-span-1">
          <div className="flex items-center gap-3">
            <BrandLogo width={32} height={32} className="size-8 rounded-[6px] object-cover" />
            <strong className="text-[14px] font-semibold tracking-[-0.01em] text-[#E6EDF7]" style={{ fontFamily: 'var(--font-space-grotesk), "Space Grotesk", ui-sans-serif, sans-serif' }}>Gemini Nexus</strong>
          </div>
          <p className="mt-4 max-w-xs text-[14px] leading-[1.6] text-[#93A4BC]">
            Academic and technical support for students and professionals in Ghana. You get a specialist, a clear quote, and a tracked ticket.
          </p>
        </div>
        <div>
          <p className="text-[12px] font-semibold text-[#93A4BC]">Pages</p>
          <ul className="mt-3 space-y-2 text-[14px] text-[#93A4BC]">
            {nav.map((i) => (
              <li key={i.href}>
                <a href={i.href} className="rounded-[2px] transition-colors hover:text-[#22D3EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">{i.label}</a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-[12px] font-semibold text-[#93A4BC]">Legal</p>
          <ul className="mt-3 space-y-2 text-[14px] text-[#93A4BC]">
            {legal.map((i) => (
              <li key={i.href}>
                <a href={i.href} className="rounded-[2px] transition-colors hover:text-[#22D3EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">{i.label}</a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-[12px] font-semibold text-[#93A4BC]">Contact</p>
          <a href="https://wa.me/233206478727" className="mt-3 inline-flex min-h-[44px] items-center rounded-[2px] text-[14px] text-[#93A4BC] underline decoration-[#93A4BC]/40 underline-offset-4 transition-colors hover:text-[#22D3EE] hover:decoration-[#22D3EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">
            WhatsApp
          </a>
          <p className="mt-2 text-[14px] leading-[1.6] text-[#93A4BC]">Or use <a href="/chat" className="rounded-[2px] text-[#22D3EE] underline decoration-[#22D3EE]/40 underline-offset-4 hover:decoration-[#22D3EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">live chat</a> on the site.</p>
        </div>
      </div>
      <div className="border-t border-[#1B2A40] px-5 py-5">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-3 text-[12px] leading-[1.6] text-[#93A4BC] sm:flex-row lg:px-8">
          <p>© {new Date().getFullYear()} Gemini Nexus. All rights reserved.</p>
          <p>Guidance and consultation, handled with care.</p>
        </div>
      </div>
    </footer>
  )
}

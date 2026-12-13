import { BrandLogo } from '@/components/branding'

const links = [
  { href: '/track', label: 'Track a ticket' },
  { href: '/faq', label: 'FAQ' },
  { href: '/about', label: 'About' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
]

export function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#06121d]">
      <div className="mx-auto flex max-w-6xl flex-col gap-5 px-5 py-7 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <a href="/" className="flex min-h-12 items-center gap-3">
          <BrandLogo width={36} height={36} className="size-9 rounded-lg object-cover" />
          <span className="font-semibold text-white">Gemini Nexus</span>
        </a>
        <nav aria-label="Footer links" className="flex flex-wrap gap-x-5 gap-y-2">
          {links.map((link) => <a key={link.href} href={link.href} className="flex min-h-12 items-center text-base text-slate-300 hover:text-white">{link.label}</a>)}
        </nav>
        <p className="text-base text-slate-500">© {new Date().getFullYear()} Gemini Nexus</p>
      </div>
    </footer>
  )
}

import { redirect } from 'next/navigation'
import { getPageUser } from '@/lib/auth'
import { isOwnerRole } from '@/lib/authz'
import { audienceForRole } from '@/lib/manual-md'
import { HelpCenterClient } from './client'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Help center | Gemini Nexus' }

export default async function HelpCenterPage({ searchParams }: { searchParams: Promise<{ slug?: string }> }) {
  const user = await getPageUser()
  if (!user) redirect('/auth/signin?redirectTo=/dashboard/help')
  const params = await searchParams
  return (
    <HelpCenterClient
      audience={audienceForRole(user.role)}
      canSetup={isOwnerRole(user.role)}
      initialSlug={params.slug || 'quick-start'}
    />
  )
}

/** Breadcrumbs for the help page showing path back to Overview. */
export function HelpBreadcrumbs() {
  return (
    <nav className="flex items-center gap-2 text-xs text-slate-400 mb-3">
      <a href="/dashboard" className="hover:text-cyan-300">Overview</a>
      <span className="text-[300]">/</span>
      <span>Help center</span>
    </nav>
  )
}

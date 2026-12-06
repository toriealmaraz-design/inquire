import { redirect } from 'next/navigation'
import { getPageUser } from '@/lib/auth'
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
      canSetup={user.role === 'super_admin'}
      initialSlug={params.slug || 'quick-start'}
    />
  )
}

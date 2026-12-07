import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { needsOnboarding, getPageUser } from '@/lib/auth'
import { isPortalRole } from '@/lib/authz'
import { db } from '@/lib/db'
import { payoutDetails } from '@/lib/db/schema'
import { AgentDashboardClient } from './client'

// Signed-in pages read cookies; never prerender them.
export const dynamic = 'force-dynamic'

export default async function AgentDashboardPage() {
  const user = await getPageUser()

  if (!user) redirect('/auth/signin')
  if (needsOnboarding(user)) redirect('/onboarding')
  if (user.status !== 'active') redirect('/dashboard')
  if (!isPortalRole(user.role)) redirect('/dashboard')

  let payoutLast3: string | null = null
  try {
    const [payout] = await db.select({ number: payoutDetails.number }).from(payoutDetails).where(eq(payoutDetails.userId, user.id)).limit(1)
    if (payout?.number) payoutLast3 = payout.number.replace(/\D/g, '').slice(-3) || null
  } catch {}

  return (
    <AgentDashboardClient
      user={{
        id: String(user.id),
        name: user.name,
        email: user.email,
        image: user.avatar,
        role: user.role,
        field: user.field,
        referrerStatus: user.referrerStatus || 'none',
        workerStatus: user.workerStatus || 'none',
        profile: user.profile ?? null,
        workerProfile: user.workerProfile ?? null,
        payoutLast3,
      }}
    />
  )
}

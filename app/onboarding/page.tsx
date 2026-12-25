import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { getPageUser } from '@/lib/auth'
import { db } from '@/lib/db'
import { payoutDetails } from '@/lib/db/schema'
import { OnboardingClient } from './client'

export const dynamic = 'force-dynamic'

export default async function OnboardingPage() {
  const user = await getPageUser()
  if (!user) redirect('/auth/signin')
  if (user.status === 'rejected' || user.status === 'disabled') redirect('/dashboard')
  let payoutLast3: string | null = null
  try {
    const [payout] = await db.select({ number: payoutDetails.number }).from(payoutDetails).where(eq(payoutDetails.userId, user.id)).limit(1)
    if (payout?.number) payoutLast3 = payout.number.replace(/\D/g, '').slice(-3) || null
  } catch {}

  return (
    <OnboardingClient
      name={user.name}
      initial={(user.profile as Record<string, unknown>) || null}
      editing={!!user.onboardedAt}
      referrerStatus={user.referrerStatus || 'none'}
      workerStatus={user.workerStatus || 'none'}
      workerInitial={(user.workerProfile as Record<string, unknown>) || null}
      referrerInitial={(user.referrerProfile as Record<string, unknown>) || null}
      payoutLast3={payoutLast3}
      applicationNote={user.applicationNote || null}
    />
  )
}

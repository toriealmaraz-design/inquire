'use client'

import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

export function SignOutButton() {
  const router = useRouter()

  const signOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/')
    router.refresh()
  }

  return (
    <span className="mt-6 flex flex-col items-start gap-1">
      <a href="/dashboard/account" className="text-xs text-cyan-300 hover:underline">
        Account and data
      </a>
      <button onClick={signOut} className="text-xs text-cyan-300 hover:underline">
        Sign out
      </button>
    </span>
  )
}

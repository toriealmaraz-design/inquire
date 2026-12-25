import { createClient as createServiceClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUser } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * After a password change: end every other session for this account
 * (Group 2). Uses the service-role admin API with the current session's
 * access token and the "global" scope. Best-effort: if the service key is
 * not configured the client still signs this browser out locally.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { session } } = await supabase.auth.getSession()
  const user = session?.user
  if (!user) return NextResponse.json({ error: 'Sign in again to finish.' }, { status: 401 })

  let sessionsRevoked = false
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  if (serviceKey && supabaseUrl && session?.access_token) {
    try {
      const admin = createServiceClient(supabaseUrl, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
      const { error } = await admin.auth.admin.signOut(session.access_token, 'global')
      if (error) logError('Global sign-out after reset failed:')
      else sessionsRevoked = true
    } catch (error) {
      logError('Global sign-out after reset failed:')
    }
  }

  const actor = await getUser().catch(() => null)
  if (actor) {
    await audit({
      actor,
      action: 'auth.password_reset_complete',
      entity: 'user',
      entityId: actor.id,
      detail: { sessionsRevoked },
      request,
    }).catch(() => null)
  }
  return NextResponse.json({ ok: true, sessionsRevoked })
}

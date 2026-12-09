import { redirect } from 'next/navigation'
import { normalizeEmail } from '@/lib/email-normalize'
import { createClient } from '@/lib/supabase/server'
import { and, eq, isNull, or } from 'drizzle-orm'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { isAgentRole, isStaffRole } from '@/lib/authz'
import { logError } from '@/lib/log'

// Secret email that auto-becomes super_admin
const SUPER_ADMIN_EMAIL = process.env.SUPER_ADMIN_EMAIL

// Helper to check roles
// Leads: full field management (mark jobs paid, post announcements)
export const LEAD_ROLES = ['super_admin', 'academic_lead', 'it_graphics_lead', 'field_specialist']
// 'admin' = basic admin (e.g. a promoted agent): chats with clients, sees briefs/files, assigns jobs
export const ADMIN_ROLES = [...LEAD_ROLES, 'admin']

export function isLead(role: string | null | undefined): boolean {
  return role ? LEAD_ROLES.includes(role) : false
}
export const CHAT_ROLES = [...ADMIN_ROLES, 'agent']

export function isAdmin(role: string | null | undefined): boolean {
  return role ? ADMIN_ROLES.includes(role) : false
}

export function canChat(role: string | null | undefined): boolean {
  return role ? CHAT_ROLES.includes(role) : false
}

export type AppUser = {
  id: number
  email: string
  name: string
  avatar: string | null
  role: string | null
  status: string
  field: string | null
  referralCode: string | null
  referrerStatus?: string | null
  workerStatus?: string | null
  applicationNote?: string | null
  onboardedAt?: Date | null
  workerProfile?: unknown
  referrerProfile?: unknown
  profile?: unknown
}

// Active staff member (any chat role) or null
export async function getStaffUser(): Promise<AppUser | null> {
  const user = await getUser()
  return user && user.status === 'active' && canChat(user.role) ? user : null
}

// Give a staff member a unique referral code (created once, then reused)
export async function ensureReferralCode(user: AppUser): Promise<string> {
  if (user.referralCode) return user.referralCode
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = Math.random().toString(36).slice(2, 10).toUpperCase()
    try {
      const [row] = await db
        .update(users)
        .set({ referralCode: code })
        .where(and(eq(users.id, user.id), isNull(users.referralCode)))
        .returning({ referralCode: users.referralCode })
      if (row?.referralCode) return row.referralCode
      // Someone else set it concurrently: read it back
      const [existing] = await db.select({ referralCode: users.referralCode }).from(users).where(eq(users.id, user.id)).limit(1)
      if (existing?.referralCode) return existing.referralCode
    } catch {
      // unique collision: try another code
    }
  }
  throw new Error('Could not create referral code')
}

// Thrown when someone IS signed in with Supabase but our database can't be reached.
export class AccountLookupError extends Error {}

// For pages: signed out -> null; database failure -> AccountLookupError (no silent sign-in loop)
export async function getUserOrThrow(): Promise<AppUser | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return null
  try {
    return await loadAppUser(user)
  } catch (error) {
    logError('Account lookup failed (check DATABASE_URL):')
    throw new AccountLookupError('account_lookup_failed')
  }
}

// Never prints credentials — only compares the Supabase project refs embedded in
// the public URL and the pooler username so admins get an actionable diagnosis.
function accountLookupDetail(): 'db_missing' | 'db_invalid' | 'db_project_mismatch' | 'db_unreachable' {
  const databaseUrl = process.env.DATABASE_URL
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!databaseUrl || !supabaseUrl) return 'db_missing'
  try {
    const dbRef = new URL(databaseUrl).username.split('.')[1] || ''
    const appRef = new URL(supabaseUrl).hostname.split('.')[0]
    if (dbRef && appRef && dbRef !== appRef) return 'db_project_mismatch'
  } catch {
    return 'db_invalid'
  }
  return 'db_unreachable'
}

// For pages: like getUserOrThrow, but a database failure sends the person to the
// sign-in page WITH an explanation instead of looping silently.
export async function getPageUser(): Promise<AppUser | null> {
  let user: AppUser | null = null
  let failed = false
  try {
    user = await getUserOrThrow()
  } catch (error) {
    if (!(error instanceof AccountLookupError)) throw error
    failed = true
  }
  if (failed) redirect(`/auth/signin?error=account_lookup_failed&detail=${accountLookupDetail()}`)
  return user
}

// Approved staff (not the super admin) must finish the skills questionnaire first.
// Pending accounts that have not chosen participation modes yet also start here.
export function needsOnboarding(user: AppUser) {
  if (user.role === 'super_admin') return false
  if (user.status === 'active' && !user.onboardedAt) return true
  return user.status === 'pending' && !user.onboardedAt && (user.referrerStatus || 'none') === 'none' && (user.workerStatus || 'none') === 'none'
}

/**
 * Where a signed-in user should land. One helper so the dashboard, the landing
 * endpoint and the MFA flow cannot disagree (and never bounce each other).
 */
export function landingPathFor(user: AppUser): string {
  if (needsOnboarding(user)) return '/onboarding'
  if (isAgentRole(user.role)) return '/agent/dashboard'
  if (isStaffRole(user.role)) return '/dashboard'
  return '/dashboard'
}

// For API routes: any failure -> null (routes answer 403)
export async function getUser(): Promise<AppUser | null> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user?.email) return null
    return await loadAppUser(user)
  } catch (error) {
    logError('getUser error:')
    return null
  }
}

// Push the super admin once per new signup (marks the user so it never repeats)
async function notifySignup(u: { id: number; name: string; email: string }) {
  try {
    const [claimed] = await db
      .update(users)
      .set({ signupNotified: true })
      .where(and(eq(users.id, u.id), eq(users.signupNotified, false)))
      .returning({ id: users.id })
    if (!claimed) return
    const { sendPush } = await import('@/lib/push')
    const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, 'super_admin'))
    await sendPush({ userIds: admins.map((a) => a.id) }, { title: 'New signup waiting for approval', body: `${u.name} (${u.email})`, url: '/dashboard', tag: `signup-${u.id}` })
  } catch (error) {
    logError('Signup push failed:')
  }
}

type AuthUser = { id: string; email?: string; user_metadata?: Record<string, any> }

async function loadAppUser(user: AuthUser): Promise<AppUser> {
  const email = normalizeEmail(user.email)
  if (!email) throw new Error('Auth user has no email')
  const meta = user.user_metadata || {}

  // Group 2: accounts link by auth id only. Email is a contact detail,
  // never an identity key — a matching email alone no longer attaches a
  // session to someone else's row.
  const [dbUser] = await db
    .select()
    .from(users)
    .where(eq(users.authId, user.id))
    .limit(1)
  if (dbUser) {
    if (dbUser.status === 'deleted') throw new Error('account_deleted')
    if (dbUser.status === 'pending' && !dbUser.signupNotified) await notifySignup(dbUser)
    return dbUser
  }

  // New account: default role 'agent'; the super admin email gets 'super_admin'.
  // Provider name/avatar are captured only here, on first sign-in — later
  // logins never overwrite the stored name (Group 2 item 10).
  const isSuperAdmin = !!SUPER_ADMIN_EMAIL && email === normalizeEmail(SUPER_ADMIN_EMAIL)
  const displayName = (meta.full_name || meta.name || email.split('@')[0] || '')
    .replace(/\s+/g, ' ').trim().slice(0, 255)
  const [newUser] = await db
    .insert(users)
    .values({
      authId: user.id,
      email,
      name: displayName || email.split('@')[0],
      avatar: typeof meta.avatar_url === 'string' ? meta.avatar_url : null,
      role: isSuperAdmin ? 'super_admin' : 'agent',
      status: isSuperAdmin ? 'active' : 'pending', // everyone else waits for approval
    })
    .onConflictDoNothing()
    .returning()
  if (newUser) {
    if (!isSuperAdmin) await notifySignup(newUser)
    return newUser
  }

  // Created at the same moment by another tab: read it back by auth id.
  const [existing] = await db.select().from(users).where(eq(users.authId, user.id)).limit(1)
  if (existing && existing.status !== 'deleted') return existing
  throw new Error('Could not create account row')
}

// Check if current user is super admin
export async function requireSuperAdmin(): Promise<boolean> {
  const user = await getUser()
  return user?.role === 'super_admin'
}

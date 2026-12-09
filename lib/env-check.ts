/**
 * Startup configuration guard. Reports only the *names* of missing required
 * variables — never their values, prefixes or lengths — so a boot typo is
 * obvious in the platform logs without leaking anything.
 */
const REQUIRED = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'DATABASE_URL',
  'SUPER_ADMIN_EMAIL',
  'NEXT_PUBLIC_SITE_URL',
] as const

export function missingRequiredEnv(): string[] {
  return REQUIRED.filter((name) => !(process.env[name] || '').trim())
}

export function reportMissingEnv(): string[] {
  const missing = missingRequiredEnv()
  if (missing.length) {
    console.error(`Environment check: missing required variables (names only): ${missing.join(', ')}`)
  }
  return missing
}

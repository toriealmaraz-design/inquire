/**
 * Shared Supabase cookie options. Supabase defaults omit the Secure flag, so
 * production sessions could travel over plain HTTP. We keep httpOnly false
 * because the browser client must read the session, but force Secure on
 * HTTPS deployments and keep a host-only (no Domain) cookie so preview,
 * production and custom domains each get their own session.
 */
export const SUPABASE_COOKIE_OPTIONS = {
  path: '/',
  sameSite: 'lax' as const,
  httpOnly: false,
  secure: process.env.NODE_ENV === 'production',
  // Long-lived refresh cookie; the signed idle policy still limits activity.
  maxAge: 400 * 24 * 60 * 60,
}

/**
 * Next.js runs this once per server start (Node runtime). It only reports the
 * names of missing required env vars; values are never read into logs.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { reportMissingEnv } = await import('@/lib/env-check')
  reportMissingEnv()
}

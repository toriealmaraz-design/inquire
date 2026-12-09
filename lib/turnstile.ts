/**
 * Cloudflare Turnstile verification (Group 4, free tier).
 * Inert until TURNSTILE_SECRET_KEY is configured: with no secret set,
 * verification passes (local development keeps working) and the UI widget
 * simply does not render.
 */
export function turnstileConfigured(): boolean {
  return !!process.env.TURNSTILE_SECRET_KEY?.trim()
}

export async function verifyTurnstile(token: string | null | undefined, remoteIp?: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim()
  if (!secret) return true
  if (!token || typeof token !== 'string') return false
  try {
    const body = new FormData()
    body.set('secret', secret)
    body.set('response', token)
    if (remoteIp && remoteIp !== 'unknown') body.set('remoteip', remoteIp)
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return false
    const json = await res.json().catch(() => null) as { success?: boolean } | null
    return json?.success === true
  } catch {
    // Generic message only: never log the token, secret or response body.
    console.error('Turnstile verification failed')
    return false
  }
}

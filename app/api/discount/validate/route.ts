import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

function parseCodes(): Record<string, number> {
  const raw = process.env.DISCOUNT_CODES_JSON
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const out: Record<string, number> = {}
    for (const [k, v] of Object.entries(parsed)) {
      const code = k.trim().toUpperCase()
      const pct = typeof v === 'number' ? v : Number(v)
      if (code && Number.isFinite(pct) && pct > 0 && pct <= 100) out[code] = Math.round(pct)
    }
    return out
  } catch {
    return {}
  }
}

export async function POST(req: Request) {
  let body: { code?: string } = {}
  try { body = await req.json() } catch { return NextResponse.json({ valid: false }, { status: 400 }) }
  const code = String(body.code || '').trim().toUpperCase()
  if (!code) return NextResponse.json({ valid: false, reason: 'missing' }, { status: 400 })
  const codes = parseCodes()
  const percent = codes[code]
  if (!percent) return NextResponse.json({ valid: false })
  return NextResponse.json({ valid: true, percent })
}

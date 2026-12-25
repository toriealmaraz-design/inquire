import { NextResponse } from 'next/server'
import { guard } from '@/lib/authz-server'
import { computeQuote, loadPricingConfig, quoteMessage } from '@/lib/quote'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const allowed = await guard('manage_tickets')
  if (!allowed.ok) return allowed.response

  const params = new URL(request.url).searchParams
  const config = await loadPricingConfig()
  const result = computeQuote(config, {
    lane: params.get('lane') || '',
    hours: params.get('hours') ? Number(params.get('hours')) : null,
    pages: params.get('pages') ? Number(params.get('pages')) : null,
    deadline: params.get('deadline'),
    academicLevel: params.get('academicLevel'),
    citationAudit: params.get('citationAudit') === '1',
  })

  return NextResponse.json({
    config,
    result,
    message: quoteMessage({ ticketId: params.get('ticketId') || 'your ticket', result }),
  })
}

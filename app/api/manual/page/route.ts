import { NextResponse } from 'next/server'
import { getStaffUser } from '@/lib/auth'
import { audienceForRole, manualPage, mdToHtml } from '@/lib/manual-md'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const user = await getStaffUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const slug = new URL(request.url).searchParams.get('slug') || ''
  const audience = audienceForRole(user.role)
  const page = manualPage(audience, slug)
  if (!page) return NextResponse.json({ error: 'Page not found.' }, { status: 404 })
  const text = page.body
    .replace(/^#{1,3}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^\n*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  return NextResponse.json({
    slug: page.slug,
    title: page.title,
    lastReviewed: page.lastReviewed,
    html: mdToHtml(page.body),
    text,
  })
}

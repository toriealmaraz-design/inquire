import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { isAgentRole, principalOf } from '@/lib/authz'

export type ManualAudience = 'owner' | 'specialist' | 'agent'

export type ManualPage = {
  slug: string
  title: string
  audience: ManualAudience
  lastReviewed: string
  order: number
  excerpt: string
  body: string
}

const TTL_MS = 30_000
let cache: { at: number; byAudience: Record<ManualAudience, ManualPage[]> } | null = null

function parsePage(audience: ManualAudience, slug: string, raw: string): ManualPage {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  const front: Record<string, string> = {}
  let body = raw
  if (match) {
    body = match[2]
    for (const line of match[1].split('\n')) {
      const kv = line.match(/^([a-z_]+):\s*(.*)$/)
      if (kv) front[kv[1]] = kv[2].trim()
    }
  }
  const firstHeading = body.match(/^#\s+(.+)$/m)?.[1]?.trim()
  const excerptSource = body
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('#') && !l.startsWith('-') && !/^\d+\./.test(l)) || ''
  return {
    slug,
    title: front.title || firstHeading || slug,
    audience: (front.audience as ManualAudience) || audience,
    lastReviewed: front.last_reviewed || '—',
    order: Number(front.order || 99),
    excerpt: excerptSource.replace(/\*\*/g, '').slice(0, 180),
    body,
  }
}

function loadAll(): Record<ManualAudience, ManualPage[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.byAudience
  const byAudience: Record<ManualAudience, ManualPage[]> = { owner: [], specialist: [], agent: [] }
  for (const audience of Object.keys(byAudience) as ManualAudience[]) {
    const dir = join(process.cwd(), 'content', 'manual', audience)
    if (!existsSync(dir)) continue
    const pages: ManualPage[] = []
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
      try {
        const raw = readFileSync(join(dir, file), 'utf8')
        pages.push(parsePage(audience, file.replace(/\.md$/, ''), raw))
      } catch {}
    }
    pages.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
    byAudience[audience] = pages
  }
  cache = { at: Date.now(), byAudience }
  return byAudience
}

export function manualIndex(audience: ManualAudience) {
  return loadAll()[audience].map(({ body: _body, ...rest }) => rest)
}

export function manualPage(audience: ManualAudience, slug: string): ManualPage | null {
  if (!/^[a-z0-9-]+$/.test(slug)) return null
  return loadAll()[audience].find((p) => p.slug === slug) ?? null
}

export function manualAllPages(audience: ManualAudience): ManualPage[] {
  return loadAll()[audience]
}

export type ManualHit = { slug: string; title: string; excerpt: string; lastReviewed: string }

export function searchManual(audience: ManualAudience, query: string, limit = 8): ManualHit[] {
  const needle = query.trim().toLowerCase()
  if (needle.length < 2) return []
  const scored = loadAll()[audience].map((page) => {
    const title = page.title.toLowerCase()
    const excerpt = page.excerpt.toLowerCase()
    const body = page.body.toLowerCase()
    let score = 0
    if (title.includes(needle)) score += 10
    if (excerpt.includes(needle)) score += 5
    if (body.includes(needle)) score += 2
    const at = body.indexOf(needle)
    const snippet = at >= 0
      ? page.body.slice(Math.max(0, at - 60), at + 140).replace(/\s+/g, ' ').trim()
      : page.excerpt
    return { slug: page.slug, title: page.title, excerpt: snippet, lastReviewed: page.lastReviewed, score }
  }).filter((h) => h.score > 0)
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map(({ score: _score, ...rest }) => rest)
}

/** Audience for a signed-in account, from its system role. */
export function audienceForRole(role: string | null | undefined): ManualAudience {
  if (principalOf(role) === 'specialist') return 'specialist'
  if (isAgentRole(role)) return 'agent'
  return 'owner'
}

// ---------------------------------------------------------------------------
// Minimal Markdown → HTML renderer for trusted repo content (authored by the
// owner). Input is escaped first; only a safe subset (headings, lists,
// paragraphs, bold/italic/code/links) is converted.
// ---------------------------------------------------------------------------

function esc(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function inline(text: string): string {
  return esc(text)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\((\/[^)\s]+|https:\/\/[^)\s]+)\)/g, '<a href="$2" class="text-cyan-300 underline">$1</a>')
}

export function mdToHtml(md: string): string {
  const out: string[] = []
  const lines = md.split('\n')
  let listType: 'ul' | 'ol' | null = null
  const closeList = () => {
    if (listType) { out.push(listType === 'ul' ? '</ul>' : '</ol>'); listType = null }
  }
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) { closeList(); continue }
    const heading = line.match(/^(#{1,3})\s+(.+)$/)
    if (heading) {
      closeList()
      const level = heading[1].length
      const tag = level === 1 ? 'h2' : level === 2 ? 'h3' : 'h4'
      const cls = level === 1
        ? 'mt-2 text-2xl font-bold text-white'
        : level === 2
          ? 'mt-8 text-xl font-bold text-white'
          : 'mt-6 text-base font-bold text-slate-100'
      out.push(`<${tag} class="${cls}">${inline(heading[2])}</${tag}>`)
      continue
    }
    const ul = line.match(/^[-*]\s+(.+)$/)
    const ol = line.match(/^\d+\.\s+(.+)$/)
    if (ul || ol) {
      const want = ul ? 'ul' : 'ol'
      if (listType !== want) { closeList(); out.push(want === 'ul' ? '<ul class="mt-2 list-disc space-y-1.5 pl-6">' : '<ol class="mt-2 list-decimal space-y-1.5 pl-6">'); listType = want }
      out.push(`<li>${inline((ul || ol)![1])}</li>`)
      continue
    }
    closeList()
    out.push(`<p class="mt-3">${inline(line)}</p>`)
  }
  closeList()
  return out.join('\n')
}

export function manualDirMtime(): number {
  try {
    return statSync(join(process.cwd(), 'content', 'manual')).mtimeMs
  } catch {
    return 0
  }
}

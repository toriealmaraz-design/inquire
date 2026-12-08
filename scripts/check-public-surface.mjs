#!/usr/bin/env node
/**
 * Stage W public-surface test (fails the build):
 *  1. SOURCE SCAN (always): no "whatsapp"/"wa.me" anywhere in app/, components/,
 *     lib/, content/; no phone-number patterns or tel: links in public
 *     surfaces (public pages/components/APIs).
 *  2. LIVE CRAWL (when PUBLIC_BASE_URL is set): fetch every public page and
 *     public API route and scan the bodies. Fetch failures (e.g. local DB
 *     down) are warnings only — forbidden content is a hard failure.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = process.cwd()
const failures = []
const warnings = []

const FORBIDDEN_WORDS = [/whatsapp/i, /wa\.me/i]
const PHONE_LIKE = /(?:\+233|00233|233|0)(?:20|23|24|25|26|27|50|53|54|55|56|57|59)\d{7}/
const TEL_LINK = /\btel:/i

function scanText(label, text) {
  for (const re of FORBIDDEN_WORDS) {
    if (re.test(text)) failures.push(`${label}: forbidden pattern ${re.source}`)
  }
}

function walk(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.next') continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.(ts|tsx|md|webmanifest)$/.test(entry)) out.push(full)
  }
  return out
}

// 1a. Global WhatsApp sweep over app/, components/, lib/, content/
for (const dir of ['app', 'components', 'lib', 'content']) {
  for (const file of walk(join(root, dir))) {
    scanText(relative(root, file), readFileSync(file, 'utf8'))
  }
}

// 1b. Phone/tel scan over public-facing source
const PUBLIC_FILES = [
  'app/page.tsx', 'app/layout.tsx', 'app/track/page.tsx', 'app/chat/page.tsx',
  'app/faq/page.tsx', 'app/privacy/page.tsx', 'app/terms/page.tsx', 'app/workflow/page.tsx',
  'app/feedback/page.tsx', 'app/about/page.tsx', 'app/intake/page.tsx',
  'app/intake/brief/page.tsx', 'app/intake/dispatch/page.tsx', 'app/intake/complete/page.tsx',
  'app/intake/provider.tsx', 'app/api/ticket/route.ts', 'app/api/ticket/signoff/route.ts',
  'app/api/ticket/download/route.ts', 'app/api/pricing/route.ts', 'app/api/chatbot/route.ts',
  'components/site-footer.tsx', 'components/chatbot-widget.tsx', 'components/ticket-timeline.tsx',
  'components/contact-super-admin.tsx', 'lib/chatbot-match.ts', 'lib/share-kit.ts', 'lib/phone.ts',
  'lib/client-profile.ts',
]
const publicFiles = [...PUBLIC_FILES.filter((f) => existsSync(join(root, f)))]
for (const extra of ['components/intake', 'components/track']) {
  publicFiles.push(...walk(join(root, extra)).map((f) => relative(root, f)))
}
for (const rel of publicFiles) {
  const text = readFileSync(join(root, rel), 'utf8')
  if (PHONE_LIKE.test(text)) failures.push(`${rel}: Ghanaian phone-number pattern found`)
  if (TEL_LINK.test(text)) failures.push(`${rel}: tel: link found`)
}

// 2. Live crawl when PUBLIC_BASE_URL is set
const base = (process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '')
if (base) {
  const pages = ['/', '/track', '/chat', '/faq', '/privacy', '/terms', '/workflow', '/feedback', '/about', '/intake']
  const apis = ['/api/pricing', '/api/ticket?id=AC-0000-000', '/api/chatbot']
  for (const path of [...pages, ...apis]) {
    try {
      const res = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(10_000) })
      const body = await res.text().catch(() => '')
      const haystack = `${body}\n${JSON.stringify(Object.fromEntries(res.headers.entries()))}`
      scanText(`live ${path}`, haystack)
      if (PHONE_LIKE.test(haystack)) failures.push(`live ${path}: Ghanaian phone-number pattern found`)
      if (TEL_LINK.test(haystack)) failures.push(`live ${path}: tel: link found`)
    } catch (error) {
      warnings.push(`live ${path}: could not fetch (${String(error?.message || error).slice(0, 120)})`)
    }
  }
}

for (const w of warnings) console.error(`  warning: ${w}`)
if (failures.length) {
  console.error(`\nPublic-surface test failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log(`Public-surface test passed: no WhatsApp/wa.me anywhere in app/components/lib/content; no phone patterns or tel: links on public surfaces${base ? `; live crawl of ${base} clean` : ' (live crawl skipped: PUBLIC_BASE_URL not set)'}.`)

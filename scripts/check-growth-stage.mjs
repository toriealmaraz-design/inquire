#!/usr/bin/env node
/**
 * Stage G checks (run via `npm run test:growth`):
 *  - executed attribution/path/link/conversion rules from lib/growth-core.ts;
 *  - source wiring: tracker + intake attribution, submission/referral funnel
 *    events, admin growth report + link builder, SEO files, SQL §25 G slice.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (rel) => readFileSync(join(root, rel), 'utf8')
const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }

const core = await import('../lib/growth-core.ts')
const {
  buildTrackedLink,
  conversionPercent,
  parseAttribution,
  sanitizeAttribution,
  sanitizeGrowthEvent,
  sanitizeGrowthPath,
  sanitizeReferrerHost,
  slugifyGrowthValue,
} = core

check(slugifyGrowthValue(' TikTok Paid Post!! ', 80) === 'tiktok-paid-post', 'slugify must lowercase and hyphenate campaign labels')
check(slugifyGrowthValue('Exam-Season 2026', 80) === 'exam-season-2026', 'slugify must keep digits')
const attribution = parseAttribution(new URLSearchParams('utm_source=Instagram&utm_medium=Paid+Post&utm_campaign=Exam%20Season'))
check(attribution.source === 'instagram' && attribution.medium === 'paid-post' && attribution.campaign === 'exam-season', `parseAttribution failed: ${JSON.stringify(attribution)}`)
check(sanitizeAttribution({ source: 'A B', medium: null, campaign: 'x'.repeat(200) }).campaign.length === 120, 'attribution values must be length-capped')

check(sanitizeGrowthPath('/intake/brief?utm_source=x') === '/intake/brief', 'path sanitiser must strip the query string')
check(sanitizeGrowthPath('/') === '/', 'root path must be tracked')
check(sanitizeGrowthPath('/dashboard') === null, 'staff paths must not be tracked')
check(sanitizeGrowthPath('https://example.com/intake') === null, 'absolute URLs must not be tracked as paths')
check(sanitizeReferrerHost('https://www.google.com/search?q=0244000000') === 'www.google.com', 'referrer must keep the hostname only')
check(sanitizeGrowthEvent({ event: 'page_view', path: '/', source: 'TikTok', medium: '', campaign: 'Launch', content: '', referrer: 'https://tiktok.com/@x/video/1' })?.referrerHost === 'tiktok.com', 'event sanitiser must reduce referrers to hosts')
check(sanitizeGrowthEvent({ event: 'steal_data', path: '/', source: '', medium: '', campaign: '', content: '' }) === null, 'unknown events must be rejected')
check(sanitizeGrowthEvent({ event: 'brief_submitted', path: '/intake', source: 'Direct', medium: '', campaign: '', content: '' })?.source === 'direct', 'brief_submitted events must slugify the source')

const link = buildTrackedLink('https://gemini-nexus.com', '/intake', { source: 'TikTok', medium: 'Paid Post', campaign: 'Exam Season', content: '' }, { track: 'academic' })
const parsed = new URL(link)
check(parsed.pathname === '/intake' && parsed.searchParams.get('utm_source') === 'tiktok' && parsed.searchParams.get('utm_campaign') === 'exam-season' && parsed.searchParams.get('track') === 'academic', `tracked link failed: ${link}`)
check(!buildTrackedLink('https://gemini-nexus.com', '/', {}).includes('utm_'), 'empty attribution must not add utm parameters')

check(conversionPercent(1, 4) === 25, 'conversionPercent 1/4 = 25')
check(conversionPercent(3, 0) === null, 'conversionPercent must guard zero denominators')

// --- wiring ---
for (const rel of ['supabase_setup.sql', 'supabase_merged.sql']) {
  const sql = read(rel)
  check(sql.includes('create table if not exists public.growth_events'), `${rel}: missing growth_events table`)
  check(sql.includes('growth_events_source_campaign_idx'), `${rel}: missing growth source/campaign index`)
  check(sql.includes('growth_events_select_staff'), `${rel}: missing staff-only growth policy`)
}
check(read('lib/db/schema.ts').includes("pgTable('growth_events'"), 'Drizzle schema missing growth_events')

const tracker = read('components/growth-tracker.tsx')
check(tracker.includes('sendBeacon'), 'tracker must use sendBeacon for page views')
check(tracker.includes('GROWTH_ATTRIBUTION_KEY'), 'tracker must persist attribution across public pages')
check(read('app/layout.tsx').includes('<GrowthTracker />'), 'layout must mount the growth tracker')

const provider = read('app/intake/provider.tsx')
check(provider.includes('GROWTH_ATTRIBUTION_KEY'), 'intake must read the global attribution captured before intake')
check(provider.includes('medium: attribution.medium'), 'intake payload must carry medium/content attribution')

const submissions = read('app/api/submissions/route.ts')
check(submissions.includes("event: 'brief_submitted'"), 'submission route must record the brief_submitted funnel step')
check(read('app/r/[code]/route.ts').includes("event: 'referral_click'"), 'referral route must record referral_click events')

const growthLib = read('lib/growth.ts')
check(growthLib.includes('sanitizeGrowthEvent'), 'growth recorder must sanitise before storing')
check(!growthLib.includes('clientIp'), 'growth events must not store IP addresses')

const report = read('app/api/admin/reports/growth/route.ts')
check(report.includes("guard('view_reports')"), 'growth report must be capability-guarded')
check(report.includes('conversionPercent'), 'growth report must compute funnel conversions')
check(report.includes('growth_events'), 'growth report must read growth_events')

const insights = read('components/admin/insights-panels.tsx')
check(insights.includes('<GrowthPanel range={range} />'), 'insights must render the growth funnel panel')
check(insights.includes('<CampaignLinkBuilder />'), 'insights must render the campaign link builder')
check(read('components/admin/campaign-link-builder.tsx').includes('buildTrackedLink'), 'link builder must use the shared tracked-link builder')

check(existsSync(join(root, 'app/sitemap.ts')), 'sitemap missing')
check(existsSync(join(root, 'app/robots.ts')), 'robots file missing')
const layout = read('app/layout.tsx')
check(layout.includes('openGraph') && layout.includes('metadataBase'), 'layout must carry social/metadata-base setup')
check(read('app/privacy/page.tsx').includes('first-party growth measurement'), 'privacy policy must disclose growth measurement')
check(existsSync(join(root, 'content/manual/owner/growth.md')), 'owner manual growth page missing')

if (failures.length) {
  console.error(`\nStage G checks failed (${failures.length}):`)
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}
console.log('Stage G checks passed: attribution/link/conversion rules, tracker + intake wiring, funnel events, growth report, link builder, SEO files, SQL §25 G slice.')

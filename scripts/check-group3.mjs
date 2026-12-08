#!/usr/bin/env node
/**
 * Group 3 checks (run via `npm run test:group3`):
 *  - executed content-sniffing, size-limit wording, in-app-browser
 *    detection, and server deadline labelling (UTC label + relative text);
 *  - source wiring: browser photo preparation on every upload path,
 *    content verification, same-tab downloads, dark scheme, durable
 *    intake drafts with leave warnings, URL-kept admin filters, §28 SQL.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (rel) => readFileSync(join(root, rel), 'utf8')
const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }
const has = (text, needle) => text.includes(needle)

const { sniffImageType, formatMegabytes, sizeLimitMessage, expectedImageMime, MAX_UPLOAD_BYTES } = await import('../lib/file-sniff.ts')
const { isInAppBrowser } = await import('../lib/in-app-browser.ts')
const { deadlineLabels, formatDeadlineLabel, formatDeadlineRelative } = await import('../lib/deadline-label.ts')

const bytes = (arr) => new Uint8Array(arr)
const ascii = (s) => [...s].map((c) => c.charCodeAt(0))
check(sniffImageType(bytes([0xff, 0xd8, 0xff, 0xe0])) === 'image/jpeg', 'sniff: jpeg magic')
check(sniffImageType(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) === 'image/png', 'sniff: png magic')
check(sniffImageType(bytes([...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP')])) === 'image/webp', 'sniff: webp magic')
check(sniffImageType(bytes([...ascii('GIF89a')])) === 'image/gif', 'sniff: gif magic')
check(sniffImageType(bytes([0, 0, 0, 24, ...ascii('ftyp'), ...ascii('avif'), 0, 0])) === 'image/avif', 'sniff: avif brand')
check(sniffImageType(bytes([0, 0, 0, 24, ...ascii('ftyp'), ...ascii('heic'), 0, 0])) === 'image/heic', 'sniff: heic brand')
check(sniffImageType(bytes([0, 0, 0, 24, ...ascii('ftyp'), ...ascii('mif1'), 0, 0])) === 'image/heic', 'sniff: mif1 brand counts as heic')
check(sniffImageType(bytes([...ascii('hello world')])) === null, 'sniff: text is not an image')
check(expectedImageMime('photo.HEIF') === 'image/heic' && expectedImageMime('scan.pdf') === null, 'expectedImageMime mapping')

check(MAX_UPLOAD_BYTES === 25 * 1024 * 1024, 'upload limit must be 25 MB')
check(formatMegabytes(18 * 1024 * 1024) === '18 MB', 'formatMegabytes whole MB')
check(sizeLimitMessage(18 * 1024 * 1024, MAX_UPLOAD_BYTES, 'photo') === 'This photo is 18 MB. The limit is 25 MB.', 'sizeLimitMessage exact wording')

check(isInAppBrowser('Mozilla/5.0 (iPhone) TikTok 35.0 app') === true, 'detect TikTok webview')
check(isInAppBrowser('Mozilla/5.0 (iPhone) Instagram 300.0') === true, 'detect Instagram webview')
check(isInAppBrowser('Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36') === false, 'desktop Chrome is not an in-app browser')
check(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit/605 Safari/604') === false, 'mobile Safari is not an in-app browser')

const due = new Date('2026-03-14T17:00:00Z')
const before = new Date('2026-03-14T12:00:00Z')
check(formatDeadlineLabel(due)?.includes('GMT') && formatDeadlineLabel(due)?.includes('5:00'), `deadline label must carry GMT + time, got ${formatDeadlineLabel(due)}`)
check(formatDeadlineRelative(due, before) === 'in 5 h', `relative must read "in 5 h", got ${formatDeadlineRelative(due, before)}`)
check(formatDeadlineRelative(due, new Date('2026-03-14T22:00:00Z')) === '5 h overdue', 'relative overdue wording')
check(deadlineLabels(null).deadlineLabel === null, 'null deadline labels null')

// --- photo preparation wiring ---
const prep = read('lib/image-prep.ts')
for (const needle of ['heic2any', "imageOrientation: 'from-image'", 'prepareImageFile']) {
  check(has(prep, needle), `image-prep missing ${needle}`)
}
for (const rel of ['lib/client-upload.ts', 'app/intake/provider.tsx', 'app/chat/page.tsx', 'components/admin/tickets-workspace.tsx', 'components/admin/deliverables-panel.tsx']) {
  check(has(read(rel), 'prepareImageFile'), `${rel}: uploads must prepare photos in the browser`)
}
const r2 = read('lib/storage/r2.ts')
check(has(r2, 'MAX_UPLOAD_BYTES') && has(r2, "'image/heic'"), 'storage ticket validation must allow 25 MB + HEIC')
const deliverables = read('lib/deliverables.ts')
check(has(deliverables, "family: 'heic'") && has(deliverables, "return 'heic'"), 'deliverable content verification must recognise HEIC')
const attachments = read('app/api/admin/tickets/[id]/attachments/route.ts')
check(has(attachments, 'sniffImageType') && has(attachments, 'expectedImageMime'), 'ticket attachments must verify content by magic bytes')

// --- in-app browsers + downloads ---
check(!has(read('components/track/delivery-manifest.tsx'), 'window.open('), 'client downloads must not use popups')
check(!has(read('components/admin/payments-panel.tsx'), 'window.open'), 'admin resend must not use popups')
for (const rel of ['app/layout.tsx', 'components/browser-hint.tsx']) {
  check(has(read(rel), 'BrowserHint') || has(read(rel), 'isInAppBrowser'), `${rel}: in-app hint wiring missing`)
}

// --- keyboard / colour scheme / scroll ---
const globals = read('app/globals.css')
check(!has(globals, 'color-scheme: light'), 'globals must not declare a light colour scheme')
check(has(globals, 'color-scheme: dark'), 'globals must declare dark colour scheme')
check(!has(globals, 'min-height: 100vh'), 'globals must use dynamic viewport units, not 100vh')
check(has(read('app/layout.tsx'), 'FocusScroll'), 'layout must mount focus scrolling')
check(has(read('app/layout.tsx'), 'ScrollRestore'), 'layout must restore scroll on Back')
check(has(read('components/nexus-hud.tsx'), 'bottom-20'), 'HUD must clear the floating chat button')

// --- lost input ---
const provider = read('app/intake/provider.tsx')
check(has(provider, 'localStorage.setItem(STORAGE_KEY'), 'intake draft must persist in localStorage')
check(has(provider, 'DRAFT_TTL_MS'), 'intake draft must expire')
check(has(provider, "contact: ''"), 'persisted draft must exclude contact details')
check(has(provider, 'beforeunload'), 'unsaved intake changes must warn before leaving')
const workspace = read('components/admin/tickets-workspace.tsx')
check(has(workspace, 'history.replaceState'), 'admin filters must be kept in the URL')
check(has(workspace, 'initialSearch'), 'admin filters must initialise from the URL')

// --- time zones ---
const ui = read('components/admin/ui.tsx')
check(has(ui, "timeZone: 'UTC'") && has(ui, 'GMT'), 'admin dates must be UTC-labelled')
check(has(read('app/api/submissions/route.ts'), 'deadlineLabels(effectiveDeadline(row))'), 'submissions API must compute deadline labels server-side')
check(has(read('lib/db/schema.ts'), "dueAt: timestamp('due_at', { withTimezone: true })"), 'schema dueAt must be timestamptz')
check(has(read('lib/db/schema.ts'), "anonymizedAt: timestamp('anonymized_at', { withTimezone: true })"), 'schema sanity (Group 2 column intact)')

// --- SQL §28 ---
for (const rel of ['supabase_setup.sql', 'supabase_merged.sql']) {
  const sql = read(rel)
  const s28 = sql.slice(sql.indexOf('-- 28 (Group 3 slice)'))
  check(s28.length > 400, `${rel}: §28 slice missing`)
  check(has(s28, 'set data type timestamptz'), `${rel}: §28 must convert naive timestamps`)
  check(has(s28, "values ('28')"), `${rel}: §28 missing schema_migrations marker`)
}
check(existsSync(join(root, 'content/manual/owner/files-phones-browsers.md')), 'owner manual Group 3 page missing')

if (failures.length) {
  console.error(`\nGroup 3 checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('Group 3 checks passed: content sniffing + size wording, HEIC brands, in-app detection, GMT deadline labels, photo prep wiring, dark scheme, durable drafts, §28 SQL.')

#!/usr/bin/env node
/**
 * Stage C checks (live chat only channel):
 *  - SQL §25 C slice in setup + merged files (flags, secrets, sessions, channel, owner.contact)
 *  - contact guard patterns + masking (lib/chat-guard)
 *  - client message/session routes (ticket binding via contact match, masked storage, queue/away)
 *  - staff message block + reveal logging, owner.contact gating (engine + legacy lead exclusion)
 *  - UI wiring (API sends in both chat clients, launch button, owner widget, flags review)
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (rel) => readFileSync(join(root, rel), 'utf8')
const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }
const has = (text, needle) => text.includes(needle)

// --- SQL ---
for (const rel of ['supabase_setup.sql', 'supabase_merged.sql']) {
  const sql = read(rel)
  check(has(sql, 'create table if not exists public.chat_contact_flags'), `${rel}: missing chat_contact_flags`)
  check(has(sql, 'create table if not exists public.chat_message_secrets'), `${rel}: missing chat_message_secrets`)
  check(has(sql, 'create table if not exists public.chat_sessions'), `${rel}: missing chat_sessions`)
  check(has(sql, "add column if not exists channel varchar(16)"), `${rel}: conversations.channel missing`)
  check(has(sql, "'owner.contact'"), `${rel}: owner.contact capability missing`)
}
check(has(read('lib/db/schema.ts'), "pgTable('chat_contact_flags'"), 'Drizzle schema missing chat_contact_flags')
check(has(read('lib/db/schema.ts'), "pgTable('chat_sessions'"), 'Drizzle schema missing chat_sessions')

// --- guard library ---
const guardLib = read('lib/chat-guard.ts')
for (const needle of ['PHONE_GH_RE', 'EMAIL_RE', 'LINK_RE', 'HANDLE_RE', 'maskContacts', 'maskedExcerpt', '[phone hidden]']) {
  check(has(guardLib, needle), `chat-guard missing ${needle}`)
}

// --- client routes ---
const clientMsg = read('app/api/chat/message/route.ts')
check(has(clientMsg, "guard") || has(clientMsg, 'getChatSessionFromRequest'), 'client message route must require the chat session')
check(has(clientMsg, 'contactKey(ticket.clientContact) !== contact'), 'client message must verify ticket contact before binding')
check(has(clientMsg, 'maskContacts(content, hits)'), 'client messages must be stored masked')
check(has(clientMsg, 'chatMessageSecrets'), 'client hits must keep raw text server-only for logged reveals')
check(has(clientMsg, 'queuePosition'), 'client message response must include queue position')
const sessionRoute = read('app/api/chat/session/route.ts')
check(has(sessionRoute, "action === 'start'"), 'session route must support chat start')
check(has(sessionRoute, 'consumeRateLimit'), 'session exchange must be rate limited')

// --- staff routes ---
const staffMsg = read('app/api/admin/chat/message/route.ts')
check(has(staffMsg, "guard('update_assigned_ticket')"), 'staff message must use guard(update_assigned_ticket)')
check(has(staffMsg, "code: 'contact_blocked'"), 'staff contact messages must be blocked with a reason')
check(has(staffMsg, "direction: 'staff_to_client'"), 'blocked staff attempts must be flagged')
check(has(staffMsg, "blocked: true"), 'staff blocks must be flagged blocked')
const reveal = read('app/api/admin/chat/reveal/route.ts')
check(has(reveal, "guard('reveal_contacts')"), 'reveal must require reveal_contacts capability')
check(has(reveal, "'chat.reveal'"), 'reveals must be audit-logged')
const flags = read('app/api/admin/chat-flags/route.ts')
check(has(flags, "guard('manage_tickets')"), 'flags review must be admin-gated')
check(has(flags, 'repeatCounts'), 'flags must include per-person repeat counts')

// --- owner.contact ---
const ownerContact = read('lib/owner-contact.ts')
check(has(ownerContact, "hasGranular(perms, 'owner.contact')"), 'engine path must check owner.contact capability')
check(has(ownerContact, 'isLeadRole'), 'legacy path must exclude lane leads by default')
const ownerThread = read('app/api/owner-thread/route.ts')
check(has(ownerThread, 'userHasOwnerContact'), 'owner thread routes must gate on owner.contact')
check(has(ownerThread, "direction: 'internal'"), 'owner-thread contacts must be flagged internal')
const inbox = read('app/api/admin/owner-inbox/route.ts')
check(has(inbox, "allowed.principal !== 'owner'"), 'owner inbox must be Owner-only')
const rolesAdmin = read('lib/roles-admin.ts')
check(has(rolesAdmin, "'owner.contact'"), 'community roles must be denied owner.contact in the editor invariants')

// --- notes guard ---
const notes = read('app/api/admin/tickets/[id]/notes/route.ts')
check(has(notes, 'maskContacts(note, hits)'), 'ticket notes must be stored masked when they contain contacts')
check(has(notes, "direction: 'internal'"), 'note detections must be flagged internal')

// --- UI wiring ---
const chatPage = read('app/chat/page.tsx')
check(has(chatPage, "/api/chat/message"), 'client chat must send via the guarded API')
check(has(chatPage, 'queuePosition'), 'client chat must show queue position')
check(has(chatPage, 'Nexus specialist'), 'client chat must label staff by role, never personal details')
const staffClient = read('app/agent/chat/client.tsx')
check(has(staffClient, "/api/admin/chat/message"), 'staff chat must send via the guarded API')
check(has(staffClient, '/api/admin/chat/reveal'), 'staff chat must expose logged reveal for flagged messages')
check(has(staffClient, 'Contact details hidden'), 'staff chat must show the hidden-contact chip')
check(has(staffClient, 'senderLabel'), 'staff chat must label senders by role')
check(has(read('components/chat-launch-button.tsx'), 'Chat with us'), 'public launch button must say Chat with us')
check(has(read('app/layout.tsx'), 'ChatLaunchButton'), 'layout must mount the chat launch button')
check(has(read('components/owner-thread-widget.tsx'), 'userHasOwnerContact') || has(read('components/owner-thread-widget.tsx'), '/api/owner-thread'), 'owner widget must use the gated thread API')
check(has(read('components/admin/inboxes-panel.tsx'), 'Contact-detail flags'), 'inboxes panel must surface contact flags for review')

// --- manual ---
check(existsSync(join(root, 'content/manual/owner/live-chat.md')), 'owner manual live-chat page missing')

if (failures.length) {
  console.error(`\nStage C checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('Stage C checks passed: SQL §25 (C slice), contact guard, ticket-bound sessions, staff block/reveal, owner.contact gating, UI wiring.')

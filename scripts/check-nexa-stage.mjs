#!/usr/bin/env node
/**
 * Stage N checks (run via `npm run test:nexa`):
 *  - executed evaluation set for intent/entity extraction, typo-tolerant
 *    retrieval ranking, confidence thresholds, redaction/grouping, and the
 *    grounded-answer validator from lib/nexa-core.ts;
 *  - source wiring for retrieval-first answers, the intake search tool,
 *    grouped misses + approval workflow, feedback, SQL §25 N slice.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (rel) => readFileSync(join(root, rel), 'utf8')
const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }

const core = await import('../lib/nexa-core.ts')
const {
  bestReply,
  classifyIntent,
  deriveKeywords,
  extractEntities,
  isGroundedAnswer,
  normalizeQuestionKey,
  rankReplies,
  redactSensitiveText,
  suggestedReplyForIntent,
} = core

const KB = [
  { id: 1, question: 'How much does it cost?', keywords: 'price, cost, quote, how much, ghs', reply: 'A specialist confirms a custom GHS quote after reviewing your brief.' },
  { id: 2, question: 'How do I pay after my quote is accepted?', keywords: 'pay, payment, deposit, momo, mobile money, card', reply: 'After your quote is accepted, pay securely through Paystack by card or Mobile Money.' },
  { id: 3, question: 'How can I track my brief?', keywords: 'status, track, tracking, ticket, brief', reply: 'Use the tracking page with your ticket number to see the current status.' },
  { id: 4, question: 'How long will delivery take?', keywords: 'deadline, delivery, turnaround, how long', reply: 'Your deadline is confirmed with your quote before work begins.' },
  { id: 5, question: 'How do I send my files?', keywords: 'upload, files, attach, pdf, document', reply: 'Attach your files when you submit the brief or in Live Chat for an existing brief.' },
  { id: 6, question: 'Can you write my essay?', keywords: 'essay, guidance only, cannot write finished work', reply: 'We provide guidance, structuring, debugging and formatting only.' },
]

const topId = (question) => rankReplies(question, KB, 1)[0]?.id
const expectHit = (question, id, label) => {
  const hits = rankReplies(question, KB, 1)
  check(hits[0]?.id === id && hits[0].confidence >= 0.42, `${label}: expected #${id} at >=0.42, got #${hits[0]?.id} at ${hits[0]?.confidence}`)
}

expectHit('How much will proofreading 10 pages cost?', 1, 'pricing')
expectHit('How much for proffreading my acsignment?', 1, 'pricing with typos')
expectHit('Can I pay with MoMo after my quote is accepted?', 2, 'payment')
expectHit('Where is my brief AC-2610-001?', 3, 'status')
expectHit('When will my work be delivered?', 4, 'deadline')
expectHit('How do I upload a PDF document?', 5, 'files')
check(bestReply('Do you offer airport pickup in Kumasi?', KB) === null, 'unrelated question must stay below the answer threshold')

check(classifyIntent('How much is this?') === 'pricing', 'intent: pricing')
check(classifyIntent('Can I pay a deposit with card?') === 'payment', 'intent: payment')
check(classifyIntent('Write my full dissertation for me') === 'essay_request', 'intent: essay boundary')
check(suggestedReplyForIntent('essay_request')?.includes('cannot write finished work'), 'essay suggestion must state the guidance-only boundary')

const entities = extractEntities('My ticket is AC-2610-001, it costs GHS 250, deadline 48 hours, I need proofreading and a PDF.')
check(entities.tickets.includes('AC-2610-001'), 'entities: ticket extracted')
check(entities.amountsGhs.includes(250), 'entities: GHS amount extracted')
check(entities.deadlines.includes('48 hours'), 'entities: deadline extracted')
check(entities.services.includes('proofreading'), 'entities: service extracted')
check(entities.fileTypes.includes('pdf'), 'entities: file type extracted')

const redacted = redactSensitiveText('Email a@b.com or call 0244000000 about AC-2610-001')
check(!redacted.includes('a@b.com') && !redacted.includes('0244000000') && !redacted.includes('AC-2610-001'), `redaction must remove email/phone/ticket, got: ${redacted}`)
check(redacted.includes('[email hidden]') && redacted.includes('[phone hidden]'), 'redaction must leave typed placeholders')
check(normalizeQuestionKey('How much is proofreading??') === normalizeQuestionKey('how much is proofreading'), 'grouping key must ignore case/punctuation')
check(normalizeQuestionKey('Status of AC-2610-001?') === normalizeQuestionKey('status of ac-2610-001'), 'grouping key must ignore ticket values')
check(deriveKeywords('How much for proofreading my assignment?').includes('proofread'), 'derived keywords must use stemmed content tokens')

const payment = KB[1]
check(isGroundedAnswer(payment.reply, [payment], 'Can I pay?') === true, 'grounded validator must accept source wording')
check(isGroundedAnswer('Pay exactly GHS 50 now.', [payment], 'Can I pay?') === false, 'grounded validator must reject invented amounts')
check(isGroundedAnswer('Email a@b.com for help.', [payment], 'Can I pay?') === false, 'grounded validator must reject contact details')

// --- answer + intake wiring ---
const answerRoute = read('app/api/chatbot/answer/route.ts')
check(answerRoute.includes('searchKnowledgeBase'), 'answer route must be retrieval-first')
check(answerRoute.includes('recordMiss'), 'answer route must record grouped low-confidence misses')
check(answerRoute.includes('makeGatewayModel'), 'answer route must use the shared free-tier gateway')
check(!answerRoute.includes("gateway('google/"), 'answer route must not bypass the shared free-tier gateway')
check(answerRoute.includes('isGroundedAnswer'), 'answer route must validate model-written answers')

const intake = read('lib/agents/intake.ts')
check(intake.includes('search_knowledge_base'), 'intake agent must expose the knowledge-base search tool')
check(intake.includes('searchKnowledgeBase'), 'intake agent must inject retrieved hits, not the whole KB')
check(!intake.includes('.limit(60)'), 'intake agent must not load all KB replies into every prompt')

// --- learning loop wiring ---
const retrieval = read('lib/nexa-retrieval.ts')
check(retrieval.includes('ts_rank') && retrieval.includes('similarity('), 'retrieval must use Postgres FTS + trigram candidates')
check(retrieval.includes('normalizedKey'), 'miss recording must group by normalized key')
check(retrieval.includes('suggestedReplyForIntent'), 'miss recording must store an intent-based suggested draft')
check(retrieval.includes('recordFeedback'), 'feedback recording helper missing')

const missRoute = read('app/api/chatbot/miss/route.ts')
for (const needle of ['recordMiss', "'pending'", "'approved'", "'rejected'", 'PATCH']) {
  check(missRoute.includes(needle), `miss route missing ${needle}`)
}
const feedbackRoute = read('app/api/chatbot/feedback/route.ts')
check(feedbackRoute.includes("rating === 'up'") && feedbackRoute.includes("rating === 'down'"), 'feedback route must validate up/down ratings')
const widget = read('components/chatbot-widget.tsx')
check(widget.includes('/api/chatbot/feedback') && widget.includes('ThumbsUp') && widget.includes('ThumbsDown'), 'widget must collect thumbs feedback')
const settings = read('components/chatbot-settings.tsx')
check(settings.includes('suggestedReply'), 'settings must show suggested miss drafts')
check(settings.includes("status: 'approved'"), 'settings must mark misses approved only through the save workflow')
check(settings.includes("status: 'rejected'"), 'settings must reject misses through the workflow API')

// --- SQL + schema + manual ---
for (const rel of ['supabase_setup.sql', 'supabase_merged.sql']) {
  const sql = read(rel)
  check(sql.includes('pg_trgm'), `${rel}: missing pg_trgm setup`)
  check(sql.includes("using gin ((question || ' ' || keywords || ' ' || reply) gin_trgm_ops)"), `${rel}: missing trigram index`)
  check(sql.includes('create table if not exists public.chatbot_feedback'), `${rel}: missing chatbot_feedback table`)
  check(sql.includes('chatbot_misses_key_idx'), `${rel}: missing normalized miss grouping index`)
}
const schema = read('lib/db/schema.ts')
check(schema.includes("pgTable('chatbot_feedback'"), 'Drizzle schema missing chatbot_feedback')
check(schema.includes("normalizedKey: varchar('normalized_key'"), 'Drizzle schema missing miss normalized_key')
check(existsSync(join(root, 'content/manual/owner/nexa.md')), 'owner manual Nexa page missing')

if (failures.length) {
  console.error(`\nStage N checks failed (${failures.length}):`)
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}
console.log('Stage N checks passed: retrieval evaluation set, redaction/grouping, grounded-answer guard, intake search tool, miss workflow, feedback, SQL §25 N slice.')

/**
 * Pure Nexa retrieval helpers (Stage N).
 *
 * This module intentionally has no database, AI-provider, or Next.js imports
 * so the scoring/redaction rules can be exercised directly by
 * scripts/check-nexa-stage.mjs. Server code combines these helpers with
 * Postgres full-text/trigram candidates in lib/nexa-retrieval.ts.
 */

export type BotReply = { id: number; question: string; keywords: string; reply: string }
export type RankedReply = BotReply & { score: number; confidence: number }

export type NexaIntent =
  | 'greeting'
  | 'thanks'
  | 'human'
  | 'pricing'
  | 'payment'
  | 'status'
  | 'deadline'
  | 'files'
  | 'brief'
  | 'essay_request'
  | 'general'

export type NexaEntities = {
  tickets: string[]
  amountsGhs: number[]
  deadlines: string[]
  services: string[]
  fileTypes: string[]
  hasContact: boolean
}

const STOP = new Set(
  'a an the is are am i you we to of for in on at and or my me it do does can could would should will be with your our this that what how when where who which please pls plz hi hello hey'.split(' ')
)

const SYNONYMS: Record<string, string> = {
  momo: 'mobile money',
  cedis: 'ghs',
  cedi: 'ghs',
  ghc: 'ghs',
  money: 'payment',
  pay: 'payment',
  fee: 'price',
  fees: 'price',
  cost: 'price',
  costing: 'price',
  charge: 'price',
  charges: 'price',
  rate: 'price',
  rates: 'price',
  quote: 'price',
  quotation: 'price',
  asap: 'urgent',
  quick: 'fast',
  quickly: 'fast',
  thesis: 'dissertation',
  ppt: 'slides',
  powerpoint: 'slides',
  deck: 'slides',
  presentation: 'slides',
  cv: 'resume',
  app: 'application',
  site: 'website',
  web: 'website',
  plagiarised: 'plagiarism',
  plagiarized: 'plagiarism',
  chatgpt: 'ai',
  turnitin: 'plagiarism',
  call: 'contact',
  phone: 'contact',
  email: 'contact',
  track: 'status',
  tracking: 'status',
  update: 'status',
  brief: 'brief',
  order: 'brief',
  submit: 'brief',
  assignment: 'assignment',
  coursework: 'assignment',
}

const SERVICE_PATTERNS: { label: string; pattern: RegExp }[] = [
  { label: 'proofreading', pattern: /\b(proofread|proofreading|edit(?:ing)?|polish(?:ing)?)\b/i },
  { label: 'formatting', pattern: /\b(format|formatting|layout)\b/i },
  { label: 'dissertation', pattern: /\b(dissertation|thesis)\b/i },
  { label: 'assignment', pattern: /\b(assignment|coursework|homework)\b/i },
  { label: 'slides', pattern: /\b(slides?|presentation|powerpoint|ppt|deck)\b/i },
  { label: 'code debugging', pattern: /\b(code|coding|debug|debugging|bug|script|programming)\b/i },
  { label: 'resume', pattern: /\b(cv|resume|curriculum vitae)\b/i },
  { label: 'website', pattern: /\b(website|site|web page|webpage|landing page)\b/i },
  { label: 'research', pattern: /\b(research|literature review|journal article)\b/i },
  { label: 'data analysis', pattern: /\b(data analysis|statistics|statistical|spss|excel|dataset)\b/i },
]

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const TICKET_RE = /\b[A-Z]{2,}-\d{4}-\d{3}\b/g
const TICKET_RE_ANYCASE = /\b[A-Za-z]{2,}-\d{4}-\d{3}\b/g
const PHONE_PATTERNS = [
  /(?:\+233|00233|233|0)(?:20|23|24|25|26|27|50|53|54|55|56|57|59)[\s-]?\d{3}[\s-]?\d{4}/g,
  /\+\d[\d\s-]{8,14}\d/g,
]
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>()]+|\b[a-z0-9-]+\.(?:com|net|org|io|co|gh)\/[^\s<>()]*/gi

export function stem(w: string) {
  return w
    .replace(/(ies)$/, 'y')
    .replace(/(ing|ed|es|s)$/, '')
    .replace(/(.)\1$/, '$1')
}

export function normalizeText(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * Remove direct identifiers before a question/answer is stored, logged, or
 * sent to a model as a learning artefact. Ticket numbers are redacted for
 * stored artefacts; entity extraction runs on the original text first.
 */
export function redactSensitiveText(text: string) {
  let out = String(text || '')
  out = out.replace(EMAIL_RE, '[email hidden]')
  for (const pattern of PHONE_PATTERNS) {
    pattern.lastIndex = 0
    out = out.replace(pattern, '[phone hidden]')
  }
  out = out.replace(URL_RE, '[link hidden]')
  out = out.replace(TICKET_RE_ANYCASE, '[ticket hidden]')
  out = out.replace(/\b(password|passcode|pin)\b(\s*[:=]?\s*)\S+/gi, '$1$2[hidden]')
  out = out.replace(/(^|[^A-Za-z0-9._%+-])@[A-Za-z0-9_]{2,}/g, '$1[handle hidden]')
  return out.replace(/\s+/g, ' ').trim()
}

/** Grouping key for unanswered questions: stable across case/punctuation. */
export function normalizeQuestionKey(text: string) {
  return normalizeText(redactSensitiveText(text)).slice(0, 160)
}

export function tokenize(text: string) {
  return normalizeText(text)
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w))
    .map((w) => SYNONYMS[w] || w)
    .flatMap((w) => w.split(' '))
    .filter(Boolean)
    .map(stem)
}

export function extractEntities(text: string): NexaEntities {
  const original = String(text || '')
  const normalized = normalizeText(original)
  const tickets = [...new Set(original.toUpperCase().match(TICKET_RE) || [])]
  const amounts = new Set<number>()
  for (const match of original.matchAll(/\b(?:ghs|gh₵|cedis?)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/gi)) {
    const value = Number(match[1].replace(/,/g, ''))
    if (Number.isFinite(value)) amounts.add(value)
  }
  for (const match of original.matchAll(/([0-9][0-9,]*(?:\.\d{1,2})?)\s*(?:ghs|cedis?)\b/gi)) {
    const value = Number(match[1].replace(/,/g, ''))
    if (Number.isFinite(value)) amounts.add(value)
  }
  const deadlines = new Set<string>()
  const deadlinePatterns: [string, RegExp][] = [
    ['24 hours', /\b24\s*(?:hours?|hrs?)\b/],
    ['48 hours', /\b48\s*(?:hours?|hrs?)\b/],
    ['today', /\btoday\b|\btonight\b/],
    ['tomorrow', /\btomorrow\b/],
    ['this week', /\bthis week\b/],
    ['priority', /\bpriority\b/],
    ['urgent', /\b(urgent|asap|rush)\b/],
    ['standard', /\bstandard\b/],
  ]
  for (const [label, pattern] of deadlinePatterns) if (pattern.test(normalized)) deadlines.add(label)
  const services = SERVICE_PATTERNS.filter((s) => s.pattern.test(original)).map((s) => s.label)
  const fileTypes = [...new Set((original.match(/\b(pdf|docx?|xlsx?|pptx?|zip|png|jpe?g)\b/gi) || []).map((f) => f.toLowerCase()))]
  EMAIL_RE.lastIndex = 0
  const hasEmail = EMAIL_RE.test(original)
  const hasPhone = PHONE_PATTERNS.some((pattern) => {
    pattern.lastIndex = 0
    return pattern.test(original)
  })
  return {
    tickets,
    amountsGhs: [...amounts],
    deadlines: [...deadlines],
    services,
    fileTypes,
    hasContact: hasEmail || hasPhone,
  }
}

export function classifyIntent(text: string, entities: NexaEntities = extractEntities(text)): NexaIntent {
  const t = ` ${normalizeText(text)} `
  // Finished-work requests are a safety boundary, not a normal FAQ intent.
  if (/\b(write|complete|do|finish|prepare)\b.*\b(essay|dissertation|thesis|assignment|coursework|homework)\b/.test(t)
    || /\b(full|entire|whole)\b.*\b(essay|dissertation|assignment)\b/.test(t)) return 'essay_request'
  if (/\b(human|person|specialist|admin|someone real|real person|talk to| speak to|chat with|live chat)\b/.test(t)) return 'human'
  if (/\b(refund|pay|paid|payment|deposit|momo|mobile money|card|invoice|billing|receipt)\b/.test(t)) return 'payment'
  if (entities.tickets.length || /\b(status|track|tracking|update|where is|how far|progress)\b/.test(t)) return 'status'
  if (/\b(price|pricing|cost|charge|rate|quote|quotation|how much|ghs|cedis)\b/.test(t)) return 'pricing'
  if (/\b(start|submit|place|create|open)\b.*\b(brief|order|request)\b/.test(t) || /\bnew brief\b/.test(t)) return 'brief'
  if (/\b(deadline|deliver|delivery|turnaround|how long|when will|48 hours|24 hours|urgent|asap)\b/.test(t)) return 'deadline'
  if (/\b(file|files|upload|attach|attachment|send my|document|word|pdf)\b/.test(t)) return 'files'
  if (/^\s*(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(t)
    || /\b(hi|hello|hey)\b.{0,24}\b(gemini|nexus|nexa)\b/.test(t)) return 'greeting'
  if (/\b(thank|thanks|thx|okay|ok|great|perfect)\b/.test(t) && t.trim().length < 60) return 'thanks'
  return 'general'
}

function close(a: string, b: string) {
  if (a === b) return true
  if (Math.abs(a.length - b.length) > 2 || Math.min(a.length, b.length) < 5) return false
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return (prev[b.length] || 99) <= (Math.min(a.length, b.length) >= 8 ? 2 : 1)
}

function trigrams(text: string) {
  const compact = ` ${normalizeText(text)} `
  const grams = new Set<string>()
  for (let i = 0; i + 3 <= compact.length; i++) grams.add(compact.slice(i, i + 3))
  return grams
}

function trigramSimilarity(a: string, b: string) {
  const left = trigrams(a)
  const right = trigrams(b)
  if (!left.size || !right.size) return 0
  let overlap = 0
  for (const gram of left) if (right.has(gram)) overlap++
  return overlap / (left.size + right.size - overlap)
}

const INTENT_TERMS: Record<NexaIntent, string[]> = {
  greeting: ['hello', 'hi', 'help'],
  thanks: ['thank', 'welcome'],
  human: ['human', 'person', 'specialist', 'live chat', 'admin'],
  pricing: ['price', 'cost', 'quote', 'ghs', 'rate', 'much'],
  payment: ['payment', 'pay', 'deposit', 'momo', 'mobile money', 'card', 'refund', 'receipt'],
  status: ['status', 'track', 'brief', 'ticket', 'progress', 'update'],
  deadline: ['deadline', 'deliver', 'delivery', 'turnaround', 'long', 'urgent'],
  files: ['file', 'upload', 'attach', 'document', 'pdf', 'word'],
  brief: ['brief', 'submit', 'start', 'intake', 'order'],
  essay_request: ['guidance', 'structuring', 'debugging', 'formatting', 'cannot write'],
  general: [],
}

export function scoreReply(query: string, reply: BotReply, options?: { externalScore?: number; intent?: NexaIntent; entities?: NexaEntities }) {
  const rawQuery = ` ${normalizeText(query)} `
  const words = tokenize(query)
  if (!words.length) return 0
  const wordSet = new Set(words)
  let score = 0

  for (const kw of reply.keywords.split(',').map((k) => k.trim().toLowerCase()).filter((k) => k.length > 1)) {
    const normalizedKw = normalizeText(kw)
    if (normalizedKw.includes(' ') && rawQuery.includes(` ${normalizedKw} `)) {
      score += 4 + tokenize(normalizedKw).length
      continue
    }
    const kwTokens = tokenize(kw)
    for (const token of kwTokens) {
      if (wordSet.has(token)) score += 3
      else if (words.some((w) => close(w, token))) score += 2
    }
  }

  const questionTokens = new Set(tokenize(reply.question))
  score += words.filter((w) => questionTokens.has(w)).length * 1.2
  // Slight evidence from the answer body helps paraphrases without letting a
  // long answer win merely because it mentions many common words.
  const replyTokens = new Set(tokenize(reply.reply))
  score += words.filter((w) => replyTokens.has(w)).length * 0.2

  const similarity = Math.max(
    trigramSimilarity(query, reply.question),
    trigramSimilarity(query, reply.keywords),
  )
  score += similarity * 7

  const intent = options?.intent || classifyIntent(query)
  const candidateText = normalizeText(`${reply.question} ${reply.keywords} ${reply.reply}`)
  for (const term of INTENT_TERMS[intent]) {
    if (candidateText.includes(term)) score += 0.8
  }
  for (const service of options?.entities?.services || []) {
    if (candidateText.includes(service)) score += 1.5
  }
  if (options?.externalScore && options.externalScore > 0) score += Math.min(1, options.externalScore) * 3
  return score
}

export function scoreToConfidence(score: number) {
  if (!Number.isFinite(score) || score <= 0) return 0
  return Math.round((score / (score + 5)) * 1000) / 1000
}

export function rankReplies(
  query: string,
  replies: BotReply[],
  limit = 5,
  options?: { externalScores?: Map<number, number>; intent?: NexaIntent; entities?: NexaEntities },
) {
  const intent = options?.intent || classifyIntent(query)
  const entities = options?.entities || extractEntities(query)
  return replies
    .map((reply) => {
      const score = scoreReply(query, reply, {
        externalScore: options?.externalScores?.get(reply.id),
        intent,
        entities,
      })
      return { ...reply, score: Math.round(score * 1000) / 1000, confidence: scoreToConfidence(score) }
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || a.id - b.id)
    .slice(0, Math.max(1, limit))
}

export function bestReply(text: string, replies: BotReply[]): BotReply | null {
  const [hit] = rankReplies(text, replies, 1)
  return hit && hit.confidence >= 0.34 ? hit : null
}

export function bestReplyWithConfidence(text: string, replies: BotReply[]) {
  const [hit] = rankReplies(text, replies, 1)
  return hit || null
}

export function deriveKeywords(text: string, limit = 6) {
  return [...new Set(tokenize(text))].slice(0, limit)
}

export function suggestedReplyForIntent(intent: NexaIntent): string | null {
  switch (intent) {
    case 'pricing':
      return 'A specialist confirms a custom GHS quote after reviewing your brief. Tell us the service, size and deadline you need priced, and we will confirm the exact amount before work begins.'
    case 'payment':
      return 'After your quote is accepted, you can pay securely through Paystack by card or Mobile Money from your tracking page. Please do not share card or Mobile Money details in chat.'
    case 'status':
      return 'You can check your brief from the tracking page with the ticket number and contact used for the brief. If it is not loading, continue in Live Chat and we will check it for you.'
    case 'deadline':
      return 'Your deadline is confirmed with your quote. Send the date you need the work by in Live Chat and a specialist will confirm whether that timeline is possible.'
    case 'files':
      return 'Attach your files when you submit the brief, or in Live Chat for an existing brief. Please only send the files related to your request.'
    case 'brief':
      return 'You can start a brief in the intake portal. Add the service, size, deadline and files, and a specialist will confirm the final quote.'
    case 'human':
      return 'Our team is available in Live Chat and can continue from your question there.'
    case 'essay_request':
      return 'We provide guidance, structuring, debugging, formatting and study support only. We cannot write finished work for submission as your own, but we can help you plan, structure or improve your draft.'
    default:
      return null
  }
}

function amountsIn(text: string) {
  const values = new Set<number>()
  for (const match of String(text).matchAll(/(?:ghs|gh₵|cedis?)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/gi)) {
    const value = Number(match[1].replace(/,/g, ''))
    if (Number.isFinite(value)) values.add(value)
  }
  return values
}

/**
 * Final guard for model-written answers: grounded answers may rephrase the
 * approved replies, but they may not introduce new money amounts, links, or
 * direct contact details.
 */
export function isGroundedAnswer(answer: string, sources: BotReply[], question = '') {
  const clean = String(answer || '').trim()
  if (!clean || clean.length > 1200) return false
  if (clean !== redactSensitiveText(clean)) return false
  const allowedAmounts = new Set<number>([
    ...amountsIn(question),
    ...sources.flatMap((s) => [...amountsIn(`${s.question} ${s.keywords} ${s.reply}`)]),
  ])
  for (const amount of amountsIn(clean)) {
    if (!allowedAmounts.has(amount)) return false
  }
  const sourceText = sources.map((s) => `${s.question} ${s.keywords} ${s.reply}`).join('\n')
  const links = clean.match(/https?:\/\/[^\s)]+|www\.[^\s)]+/gi) || []
  for (const link of links) if (!sourceText.includes(link)) return false
  return true
}

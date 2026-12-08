import { asc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { chatbotFeedback, chatbotMisses, chatbotReplies } from '@/lib/db/schema'
import {
  classifyIntent,
  extractEntities,
  normalizeQuestionKey,
  rankReplies,
  redactSensitiveText,
  suggestedReplyForIntent,
  tokenize,
  type BotReply,
  type NexaEntities,
  type NexaIntent,
  type RankedReply,
} from '@/lib/nexa-core'

export type KnowledgeSearch = {
  /** Original intent/entities are computed before redaction; text stored or sent onwards is redacted. */
  question: string
  intent: NexaIntent
  entities: NexaEntities
  hits: RankedReply[]
}

type CandidateRow = BotReply & { fts_score?: unknown; trgm_score?: unknown }

async function loadAllReplies(): Promise<BotReply[]> {
  try {
    return await db
      .select({ id: chatbotReplies.id, question: chatbotReplies.question, keywords: chatbotReplies.keywords, reply: chatbotReplies.reply })
      .from(chatbotReplies)
      .where(eq(chatbotReplies.enabled, true))
      .orderBy(asc(chatbotReplies.sort), asc(chatbotReplies.id))
      .limit(200)
  } catch (error) {
    console.error('Nexa knowledge-base load failed:', error)
    return []
  }
}

async function loadPostgresCandidates(question: string): Promise<{ replies: BotReply[]; scores: Map<number, number> }> {
  const result = await db.execute(sql`
    select
      id, question, keywords, reply,
      coalesce(ts_rank(
        to_tsvector('english', question || ' ' || keywords || ' ' || reply),
        plainto_tsquery('english', ${question})
      ), 0) as fts_score,
      coalesce(similarity(question || ' ' || keywords || ' ' || reply, ${question}), 0) as trgm_score
    from chatbot_replies
    where enabled = true and (
      to_tsvector('english', question || ' ' || keywords || ' ' || reply) @@ plainto_tsquery('english', ${question})
      or similarity(question || ' ' || keywords || ' ' || reply, ${question}) > 0.04
    )
    order by (
      coalesce(ts_rank(
        to_tsvector('english', question || ' ' || keywords || ' ' || reply),
        plainto_tsquery('english', ${question})
      ), 0) * 2
      + coalesce(similarity(question || ' ' || keywords || ' ' || reply, ${question}), 0) * 3
    ) desc
    limit 25`)
  const rows = ((result.rows || []) as CandidateRow[]).map((row) => ({
    id: Number(row.id),
    question: String(row.question || ''),
    keywords: String(row.keywords || ''),
    reply: String(row.reply || ''),
    combined: Number(row.fts_score || 0) * 2 + Number(row.trgm_score || 0) * 3,
  }))
  const max = Math.max(0, ...rows.map((r) => r.combined))
  return {
    replies: rows,
    scores: new Map(rows.map((r) => [r.id, max > 0 ? r.combined / max : 0])),
  }
}

/**
 * Retrieval-first KB search. Postgres FTS/trigram supplies candidates when
 * the Stage N SQL slice is installed; the pure ranker then applies synonyms,
 * typos, entities, and intent. If either the extension or DB is unavailable,
 * it gracefully falls back to ranking the enabled KB in memory.
 */
export async function searchKnowledgeBase(input: string, limit = 5): Promise<KnowledgeSearch> {
  const entities = extractEntities(input)
  const question = redactSensitiveText(input)
  const intent = classifyIntent(input, entities)

  let hits: RankedReply[] = []
  try {
    const { replies, scores } = await loadPostgresCandidates(question)
    if (replies.length) {
      hits = rankReplies(question, replies, limit, { externalScores: scores, intent, entities })
    }
  } catch (error) {
    console.error('Nexa Postgres retrieval failed; falling back to in-memory ranking:', error)
  }

  if (!hits.length || hits[0].confidence < 0.34) {
    const replies = await loadAllReplies()
    const fallbackHits = rankReplies(question, replies, limit, { intent, entities })
    if (!hits.length || (fallbackHits[0] && fallbackHits[0].score > hits[0].score)) hits = fallbackHits
  }

  return { question, intent, entities, hits }
}

export async function recordMiss(input: string) {
  const question = redactSensitiveText(input).toLowerCase().slice(0, 300)
  if (question.length < 3) return null
  const normalizedKey = normalizeQuestionKey(input)
  if (!normalizedKey) return null
  const intent = classifyIntent(input)
  const suggestedReply = suggestedReplyForIntent(intent)

  try {
    const [row] = await db
      .insert(chatbotMisses)
      .values({ question, normalizedKey, suggestedReply, status: 'pending' })
      .onConflictDoUpdate({
        target: chatbotMisses.normalizedKey,
        set: {
          hits: sql`${chatbotMisses.hits} + 1`,
          lastAt: new Date(),
          suggestedReply: sql`coalesce(${chatbotMisses.suggestedReply}, ${suggestedReply})`,
          status: sql`case when ${chatbotMisses.status} = 'approved' then 'pending' else ${chatbotMisses.status} end`,
        },
      })
      .returning({ id: chatbotMisses.id })
    return row || null
  } catch (error) {
    // Pre-§25 deployments do not have normalized_key/status yet. Preserve the
    // old exact-question behaviour instead of losing the learning signal.
    console.error('Stage N miss upsert failed; trying legacy miss log:', error)
    try {
      const [row] = await db
        .insert(chatbotMisses)
        .values({ question })
        .onConflictDoUpdate({ target: chatbotMisses.question, set: { hits: sql`${chatbotMisses.hits} + 1`, lastAt: new Date() } })
        .returning({ id: chatbotMisses.id })
      return row || null
    } catch (legacyError) {
      console.error('Miss log failed:', legacyError)
      return null
    }
  }
}

export async function recordFeedback(input: {
  question: string
  answer: string
  rating: 'up' | 'down'
  confidence?: number | null
}) {
  const question = redactSensitiveText(input.question).slice(0, 300) || null
  const answer = redactSensitiveText(input.answer).slice(0, 1200) || null
  const confidence = typeof input.confidence === 'number' && Number.isFinite(input.confidence)
    ? Math.min(1, Math.max(0, input.confidence)).toFixed(3)
    : null
  try {
    await db.insert(chatbotFeedback).values({ question, answer, rating: input.rating, confidence })
    return true
  } catch (error) {
    console.error('Nexa feedback insert failed:', error)
    return false
  }
}

export { tokenize }

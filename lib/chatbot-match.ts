/**
 * Compatibility entry point for the browser widget/live-chat matcher.
 * The implementation now lives in lib/nexa-core.ts so the same scoring rules
 * can be used server-side with Postgres candidates and in deterministic tests.
 */
export {
  bestReply,
  bestReplyWithConfidence,
  classifyIntent,
  deriveKeywords,
  extractEntities,
  normalizeQuestionKey,
  rankReplies,
  redactSensitiveText,
  scoreToConfidence,
  suggestedReplyForIntent,
  tokenize,
  type BotReply,
  type NexaEntities,
  type NexaIntent,
  type RankedReply,
} from '@/lib/nexa-core'

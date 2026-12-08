import { bigint, boolean, date, integer, jsonb, numeric, pgTable, serial, text, timestamp, varchar, type AnyPgColumn } from 'drizzle-orm/pg-core'

// Users (supports Google OAuth and Email auth)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  authId: varchar('auth_id', { length: 255 }).notNull().unique(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  name: varchar('name', { length: 255 }).notNull(),
  avatar: text('avatar'),
  role: varchar('role', { length: 50 }), // 'super_admin', 'academic_lead', 'it_graphics_lead', 'field_specialist', 'agent'
  status: varchar('status', { length: 20 }).notNull().default('active'),
  field: varchar('field', { length: 30 }), // 'academic' | 'media' | 'systems'
  referralCode: varchar('referral_code', { length: 20 }).unique(),
  // Two-tier network: an agent may invite one level of sub-agents (depth cap 2).
  parentAgentId: integer('parent_agent_id').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  profile: jsonb('profile'),
  onboardedAt: timestamp('onboarded_at', { withTimezone: true }),
  signupNotified: boolean('signup_notified').notNull().default(false),
  // Participation modes (separate from the derived system role).
  referrerStatus: varchar('referrer_status', { length: 20 }).notNull().default('none'),
  workerStatus: varchar('worker_status', { length: 20 }).notNull().default('none'),
  workerProfile: jsonb('worker_profile'),
  referrerProfile: jsonb('referrer_profile'),
  commissionRatePercent: numeric('commission_rate_percent', { precision: 5, scale: 2 }),
  specialistRatePercent: numeric('specialist_rate_percent', { precision: 5, scale: 2 }),
  applicationNote: text('application_note'),
  nominatedAt: timestamp('nominated_at', { withTimezone: true }),
  nominatedBy: integer('nominated_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  nominationReason: text('nomination_reason'),
  // Group 2: set when the account owner deletes their account (row kept
  // anonymized so financial/audit history survives).
  anonymizedAt: timestamp('anonymized_at', { withTimezone: true }),
  referrerLevel: varchar('referrer_level', { length: 30 }),
  workerLevel: varchar('worker_level', { length: 30 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const settings = pgTable('settings', {
  id: integer('id').primaryKey().default(1),
  telegramBotToken: text('telegram_bot_token').default(''),
  telegramChatId: varchar('telegram_chat_id', { length: 50 }).default(''),
  fileRetentionDays: integer('file_retention_days').notNull().default(7),
  chatGreeting: text('chat_greeting'),
  chatAwayMessage: text('chat_away_message'),
  visitAlertAt: timestamp('visit_alert_at', { withTimezone: true }),
  autoReplyEnabled: boolean('auto_reply_enabled').notNull().default(true),
  commissionPercent: numeric('commission_percent', { precision: 5, scale: 2 }).default('10'),
  vapidPublicKey: text('vapid_public_key'),
  vapidPrivateKey: text('vapid_private_key'),
  logoUrl: text('logo_url'),
  faviconUrl: text('favicon_url'),
  // Editable pricing and notification rules (see lib/quote.ts and lib/alerts.ts).
  operationsConfig: jsonb('operations_config'),
  agentConfig: jsonb('agent_config'),
  pricingConfig: jsonb('pricing_config'),
  notificationConfig: jsonb('notification_config'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
})

// Deliverable files: metadata only — bytes live in object storage (R2 or the
// private Supabase `deliverables` bucket). See SQL §24.
export const deliverableFiles = pgTable('deliverable_files', {
  id: serial('id').primaryKey(),
  submissionId: integer('submission_id').notNull().references((): AnyPgColumn => submissions.id, { onDelete: 'cascade' }),
  uploadedBy: integer('uploaded_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  kind: varchar('kind', { length: 12 }).notNull().default('file'), // file | external_link
  originalName: varchar('original_name', { length: 255 }).notNull().default(''),
  sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull().default(0),
  contentType: varchar('content_type', { length: 120 }),
  storageKey: text('storage_key'),
  externalUrl: text('external_url'),
  linkVerifiedAt: timestamp('link_verified_at', { withTimezone: true }),
  linkVerifiedBy: integer('link_verified_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  checksumSha256: varchar('checksum_sha256', { length: 64 }),
  checksumNote: text('checksum_note'),
  versionRound: integer('version_round').notNull().default(1),
  status: varchar('status', { length: 16 }).notNull().default('draft'), // draft|submitted|approved|superseded|expired|deleted|rejected
  deleteAfter: timestamp('delete_after', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export type DeliverableFile = typeof deliverableFiles.$inferSelect
// Conversations (chat sessions with clients)
export const conversations = pgTable('conversations', {
  id: serial('id').primaryKey(),
  clientName: varchar('client_name', { length: 255 }).notNull(),
  clientEmail: varchar('client_email', { length: 255 }),
  status: varchar('status', { length: 20 }).default('active'), // 'active', 'closed'
  channel: varchar('channel', { length: 16 }).notNull().default('client'), // client | owner
  ticketId: varchar('ticket_id', { length: 20 }),
  ownerThreadUserId: integer('owner_thread_user_id').references((): AnyPgColumn => users.id, { onDelete: 'cascade' }),
  assignedTo: integer('assigned_to').references(() => users.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

// Messages in conversations
export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id').references(() => conversations.id),
  senderType: varchar('sender_type', { length: 20 }).notNull(), // 'client' or 'agent'
  senderId: integer('sender_id').references(() => users.id),
  content: text('content').notNull(),
  read: boolean('read').default(false),
  replyTo: integer('reply_to'),
  editedAt: timestamp('edited_at', { withTimezone: true }),
  reactions: jsonb('reactions'),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  rawContentPresent: boolean('raw_content_present').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

// File uploads
export const uploads = pgTable('uploads', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id').references(() => conversations.id),
  fileName: varchar('file_name', { length: 255 }).notNull(),
  fileUrl: text('file_url').notNull(),
  fileType: varchar('file_type', { length: 100 }),
  fileSize: integer('file_size'),
  uploadedBy: varchar('uploaded_by', { length: 20 }).notNull(), // 'client' or 'agent'
  userId: integer('user_id').references(() => users.id),
  // Attachments on a ticket (admin drawer). Chat uploads leave this null.
  submissionId: integer('submission_id').references((): AnyPgColumn => submissions.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const submissions = pgTable('submissions', {
  id: serial('id').primaryKey(),
  ticketId: varchar('ticket_id', { length: 20 }).notNull().unique(),
  category: varchar('category', { length: 50 }).notNull(),
  serviceType: varchar('service_type', { length: 100 }).notNull(),
  title: varchar('title', { length: 120 }),
  scope: varchar('scope', { length: 50 }),
  urgency: varchar('urgency', { length: 50 }),
  clientContact: varchar('client_contact', { length: 50 }),
  briefDetails: text('brief_details'),
  fileUrls: text('file_urls'),
  status: varchar('status', { length: 30 }).default('Pending Quote'),
  assignedTo: integer('assigned_to').references(() => users.id),
  referredBy: integer('referred_by').references(() => users.id),
  priceGhs: numeric('price_ghs', { precision: 10, scale: 2 }),
  commissionGhs: numeric('commission_ghs', { precision: 10, scale: 2 }),
  referralCommissionGhs: numeric('referral_commission_ghs', { precision: 10, scale: 2 }),
  // Upline receives the override; the referring sub-agent is identified by referredBy.
  uplineAgentId: integer('upline_agent_id').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  revisionCount: integer('revision_count').notNull().default(0),
  clientSignoffAt: timestamp('client_signoff_at', { withTimezone: true }),
  commissionStatus: varchar('commission_status', { length: 20 }).notNull().default('PENDING'),
  overrideGhs: numeric('override_ghs', { precision: 10, scale: 2 }),
  assignedAt: timestamp('assigned_at', { withTimezone: true }),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  // Specialist handoff + pre-delivery quality assurance (all nullable).
  handoffNote: text('handoff_note'),
  handoffAt: timestamp('handoff_at', { withTimezone: true }),
  qaChecklist: jsonb('qa_checklist'),
  qaSignedOffAt: timestamp('qa_signed_off_at', { withTimezone: true }),
  submittedAt: timestamp('submitted_at', { withTimezone: true }),
  submittedBy: integer('submitted_by'),
  reviewedBy: integer('reviewed_by'),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  reviewNote: text('review_note'),
  reviewRound: integer('review_round').notNull().default(1),
  paystackReference: varchar('paystack_reference', { length: 100 }),
  // Group 1: client-generated key for this brief form instance; unique when present.
  idempotencyKey: varchar('idempotency_key', { length: 80 }),
  specialistFeeGhs: numeric('specialist_fee_ghs', { precision: 10, scale: 2 }),
  quoteNetMarginGhs: numeric('quote_net_margin_ghs', { precision: 10, scale: 2 }),
  // Written by the admin payout-batch API when a MoMo batch is exported.
  payoutReference: varchar('payout_reference', { length: 120 }),
  settlementDate: timestamp('settlement_date', { withTimezone: true }),
  // Deadline the delivery desk committed to (set on assignment).
  dueAt: timestamp('due_at', { withTimezone: true }),
  // Quote builder snapshot, stored so the admin total matches what the client saw.
  quoteLane: varchar('quote_lane', { length: 100 }),
  quoteHours: numeric('quote_hours', { precision: 6, scale: 2 }),
  quotePages: numeric('quote_pages', { precision: 6, scale: 2 }),
  quoteDeadline: varchar('quote_deadline', { length: 80 }),
  quoteBreakdown: jsonb('quote_breakdown'),
  quoteSentAt: timestamp('quote_sent_at', { withTimezone: true }),
  paymentMethod: varchar('payment_method', { length: 40 }),
  // Intake source tracking (utm_source / utm_campaign / agent ref).
  source: varchar('source', { length: 80 }),
  campaign: varchar('campaign', { length: 120 }),
  // Integrity review (brief asks for finished work to submit as own).
  integrityFlag: boolean('integrity_flag').notNull().default(false),
  integrityReason: text('integrity_reason'),
  integrityReviewedAt: timestamp('integrity_reviewed_at', { withTimezone: true }),
  integrityReviewedBy: integer('integrity_reviewed_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  // Refunds/disputes: excluded from revenue totals when refunded/disputed.
  refundStatus: varchar('refund_status', { length: 20 }).notNull().default('none'),
  refundAmountGhs: numeric('refund_amount_ghs', { precision: 10, scale: 2 }),
  refundReason: text('refund_reason'),
  refundedAt: timestamp('refunded_at', { withTimezone: true }),
  refundedBy: integer('refunded_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  // Terms/privacy consent recorded at intake.
  consentAt: timestamp('consent_at', { withTimezone: true }),
  consentVersion: varchar('consent_version', { length: 20 }),
  // Self-referral review (set at assign time; blocks auto payout until cleared).
  selfReferralFlag: boolean('self_referral_flag').notNull().default(false),
  selfReferralReason: text('self_referral_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
})

// Staff announcements (field = null means everyone)
export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 120 }).notNull(),
  body: text('body').notNull(),
  field: varchar('field', { length: 30 }),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

// Web Push subscriptions (one per staff browser/device)
export const pushSubscriptions = pgTable('push_subscriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const staffAccounts = pgTable('staff_accounts', {
  id: serial('id').primaryKey(),
  fullName: varchar('full_name', { length: 120 }).notNull(),
  email: varchar('email', { length: 160 }).notNull().unique(),
  role: varchar('role', { length: 60 }).notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  mustChangePassword: boolean('must_change_password').notNull().default(true),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
export type Conversation = typeof conversations.$inferSelect
export type Message = typeof messages.$inferSelect
export type Upload = typeof uploads.$inferSelect
export type Submission = typeof submissions.$inferSelect

// Chatbot knowledge base: powers the homepage chatbot AND automatic replies in live chat
export const chatbotReplies = pgTable('chatbot_replies', {
  id: serial('id').primaryKey(),
  question: varchar('question', { length: 120 }).notNull(),
  keywords: text('keywords').notNull(),
  reply: text('reply').notNull(),
  sort: integer('sort').notNull().default(0),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

// Questions the chatbot couldn't answer (so admins can add answers)
export const chatbotMisses = pgTable('chatbot_misses', {
  id: serial('id').primaryKey(),
  question: varchar('question', { length: 300 }).notNull().unique(),
  normalizedKey: varchar('normalized_key', { length: 160 }).notNull().default(''),
  suggestedReply: text('suggested_reply'),
  status: varchar('status', { length: 16 }).notNull().default('pending'), // pending | approved | rejected
  hits: integer('hits').notNull().default(1),
  lastAt: timestamp('last_at').notNull().defaultNow(),
})

export const chatbotFeedback = pgTable('chatbot_feedback', {
  id: serial('id').primaryKey(),
  question: text('question'),
  answer: text('answer'),
  rating: varchar('rating', { length: 12 }).notNull(), // up | down
  confidence: numeric('confidence', { precision: 4, scale: 3 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export type ChatbotFeedback = typeof chatbotFeedback.$inferSelect

// First-party growth funnel events (Stage G): page path + campaign labels
// only. No IP addresses, session ids, or personal data are stored here.
export const growthEvents = pgTable('growth_events', {
  id: serial('id').primaryKey(),
  event: varchar('event', { length: 32 }).notNull(), // page_view | brief_submitted | referral_click
  path: varchar('path', { length: 80 }).notNull(),
  source: varchar('source', { length: 80 }),
  medium: varchar('medium', { length: 40 }),
  campaign: varchar('campaign', { length: 120 }),
  content: varchar('content', { length: 80 }),
  referrerHost: varchar('referrer_host', { length: 80 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export type GrowthEvent = typeof growthEvents.$inferSelect

// In-app notification inbox (the bell). Every push is also stored here.
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 160 }).notNull(),
  body: text('body'),
  url: varchar('url', { length: 300 }),
  tag: varchar('tag', { length: 80 }),
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Staff complaints to admins
export const complaints = pgTable('complaints', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  category: varchar('category', { length: 40 }).notNull().default('Other'),
  subject: varchar('subject', { length: 150 }).notNull(),
  body: text('body').notNull(),
  anonymous: boolean('anonymous').notNull().default(false),
  status: varchar('status', { length: 20 }).notNull().default('Open'),
  response: text('response'),
  respondedBy: integer('responded_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// Public customer feedback / testimonials (anyone can submit; admins moderate)
export const testimonials = pgTable('testimonials', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 120 }).notNull(),
  role: varchar('role', { length: 120 }),
  rating: integer('rating').notNull().default(5),
  body: text('body').notNull(),
  status: varchar('status', { length: 20 }).notNull().default('pending'), // 'pending' | 'approved' | 'hidden'
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})
export type Testimonial = typeof testimonials.$inferSelect

// High-risk client contacts. `phoneKey` matches the dashboard's client-folder key.
export const flaggedContacts = pgTable('flagged_contacts', {
  id: serial('id').primaryKey(),
  phone: varchar('phone', { length: 80 }).notNull(),
  phoneKey: varchar('phone_key', { length: 80 }).notNull().unique(),
  reason: varchar('reason', { length: 120 }).notNull().default('High risk'),
  note: text('note'),
  createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})
export type FlaggedContact = typeof flaggedContacts.$inferSelect

// ---------------------------------------------------------------------------
// Admin operations: audit trail, login throttling, ticket timeline, payments.
// ---------------------------------------------------------------------------

// Every sensitive staff action: who, what, when, IP.
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorId: integer('actor_id').references(() => users.id, { onDelete: 'set null' }),
  actorEmail: varchar('actor_email', { length: 255 }),
  actorRole: varchar('actor_role', { length: 50 }),
  action: varchar('action', { length: 80 }).notNull(),
  entity: varchar('entity', { length: 60 }),
  entityId: varchar('entity_id', { length: 80 }),
  detail: jsonb('detail'),
  ip: varchar('ip', { length: 80 }),
  userAgent: varchar('user_agent', { length: 300 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Durable sliding-window counters for sign-in and export rate limits.
export const authRateLimits = pgTable('auth_rate_limits', {
  key: varchar('key', { length: 200 }).primaryKey(),
  attempts: integer('attempts').notNull().default(0),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull().defaultNow(),
  blockedUntil: timestamp('blocked_until', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// Internal notes on a ticket (never shown to the client).
export const ticketNotes = pgTable('ticket_notes', {
  id: serial('id').primaryKey(),
  submissionId: integer('submission_id').notNull().references(() => submissions.id, { onDelete: 'cascade' }),
  authorId: integer('author_id').references(() => users.id, { onDelete: 'set null' }),
  body: text('body').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Immutable change timeline for a ticket.
export const ticketEvents = pgTable('ticket_events', {
  id: serial('id').primaryKey(),
  submissionId: integer('submission_id').notNull().references(() => submissions.id, { onDelete: 'cascade' }),
  actorId: integer('actor_id').references(() => users.id, { onDelete: 'set null' }),
  actorName: varchar('actor_name', { length: 255 }),
  type: varchar('type', { length: 40 }).notNull(),
  fromValue: varchar('from_value', { length: 255 }),
  toValue: varchar('to_value', { length: 255 }),
  detail: text('detail'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Money actually recorded against a ticket (GHS, with method).
export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  submissionId: integer('submission_id').notNull().references(() => submissions.id, { onDelete: 'cascade' }),
  amountGhs: numeric('amount_ghs', { precision: 10, scale: 2 }).notNull(),
  method: varchar('method', { length: 40 }).notNull(),
  status: varchar('status', { length: 20 }).notNull().default('paid'),
  reference: varchar('reference', { length: 120 }),
  note: text('note'),
  recordedBy: integer('recorded_by').references(() => users.id, { onDelete: 'set null' }),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Per-user saved ticket filters.
export const savedFilters = pgTable('saved_filters', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 80 }).notNull(),
  scope: varchar('scope', { length: 40 }).notNull().default('tickets'),
  query: jsonb('query').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Saved admin reply templates with {{placeholders}} filled per ticket.
export const cannedReplies = pgTable('canned_replies', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 120 }).notNull(),
  body: text('body').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  sort: integer('sort').notNull().default(0),
  createdBy: integer('created_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export type AuditLog = typeof auditLogs.$inferSelect
export type TicketNote = typeof ticketNotes.$inferSelect
export type TicketEvent = typeof ticketEvents.$inferSelect
export type Payment = typeof payments.$inferSelect
export type SavedFilter = typeof savedFilters.$inferSelect
export type CannedReply = typeof cannedReplies.$inferSelect

// Post-delivery client satisfaction rating (one per ticket).
export const ticketRatings = pgTable('ticket_ratings', {
  id: serial('id').primaryKey(),
  submissionId: integer('submission_id').notNull().unique().references((): AnyPgColumn => submissions.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(),
  comment: text('comment'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export type TicketRating = typeof ticketRatings.$inferSelect

// Payout details — server-only table (no RLS policies/grants for browser
// roles, like agent_secrets). MoMo numbers are masked in every API/UI.
export const payoutDetails = pgTable('payout_details', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().unique().references((): AnyPgColumn => users.id, { onDelete: 'cascade' }),
  method: varchar('method', { length: 40 }).notNull().default('Mobile Money'),
  number: text('number').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// Referral link clicks (one row per /r/[code] hit).
export const referralClicks = pgTable('referral_clicks', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references((): AnyPgColumn => users.id, { onDelete: 'cascade' }),
  code: varchar('code', { length: 40 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export type PayoutDetail = typeof payoutDetails.$inferSelect
export type ReferralClick = typeof referralClicks.$inferSelect

// Manual "Was this helpful?" feedback + copilot thumbs/reports (Part A/B).
export const manualFeedback = pgTable('manual_feedback', {
  id: serial('id').primaryKey(),
  slug: varchar('slug', { length: 80 }).notNull(),
  audience: varchar('audience', { length: 20 }).notNull(),
  helpful: boolean('helpful').notNull(),
  reason: text('reason'),
  userId: integer('user_id').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const copilotFeedback = pgTable('copilot_feedback', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  question: text('question').notNull(),
  answer: text('answer'),
  rating: varchar('rating', { length: 20 }).notNull(), // thumbs_up | thumbs_down | report
  reason: text('reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export type ManualFeedback = typeof manualFeedback.$inferSelect
export type CopilotFeedback = typeof copilotFeedback.$inferSelect

// Data-driven role architecture (Stage 1; engine behind rolesEngineEnabled).
export const capabilities = pgTable('capabilities', {
  key: varchar('key', { length: 80 }).primaryKey(),
  label: varchar('label', { length: 120 }).notNull(),
  description: text('description'),
  risk: varchar('risk', { length: 20 }).notNull().default('low'),
  protectedFlag: boolean('protected_flag').notNull().default(false),
})

export const roles = pgTable('roles', {
  key: varchar('key', { length: 60 }).primaryKey(),
  label: varchar('label', { length: 120 }).notNull(),
  track: varchar('track', { length: 30 }).notNull().default('staff'),
  rank: integer('rank').notNull().default(0),
  systemFlag: boolean('system_flag').notNull().default(false),
  description: text('description'),
  activeFlag: boolean('active_flag').notNull().default(true),
  defaultLanding: varchar('default_landing', { length: 60 }).notNull().default('Overview'),
  homeCards: jsonb('home_cards').notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const roleCapabilities = pgTable('role_capabilities', {
  roleKey: varchar('role_key', { length: 60 }).notNull().references((): AnyPgColumn => roles.key, { onDelete: 'cascade' }),
  capabilityKey: varchar('capability_key', { length: 80 }).notNull().references((): AnyPgColumn => capabilities.key, { onDelete: 'cascade' }),
  scope: varchar('scope', { length: 20 }).notNull().default('all'),
  constraints: jsonb('constraints').notNull().default({}),
})

export const userRoleAssignments = pgTable('user_role_assignments', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references((): AnyPgColumn => users.id, { onDelete: 'cascade' }),
  roleKey: varchar('role_key', { length: 60 }).notNull().references((): AnyPgColumn => roles.key, { onDelete: 'restrict' }),
  source: varchar('source', { length: 20 }).notNull().default('appointed'),
  status: varchar('status', { length: 20 }).notNull().default('active'),
  startsAt: timestamp('starts_at', { withTimezone: true }),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  grantedBy: integer('granted_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  reason: text('reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const permissionGrants = pgTable('permission_grants', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references((): AnyPgColumn => users.id, { onDelete: 'cascade' }),
  capabilityKey: varchar('capability_key', { length: 80 }).notNull().references((): AnyPgColumn => capabilities.key, { onDelete: 'cascade' }),
  scope: varchar('scope', { length: 20 }).notNull().default('own'),
  constraints: jsonb('constraints').notNull().default({}),
  reason: text('reason').notNull(),
  approverId: integer('approver_id').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const policyVersions = pgTable('policy_versions', {
  id: serial('id').primaryKey(),
  snapshot: jsonb('snapshot').notNull(),
  reason: text('reason').notNull(),
  createdBy: integer('created_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export type CapabilityRow = typeof capabilities.$inferSelect
export type RoleRow = typeof roles.$inferSelect
export type RoleCapabilityRow = typeof roleCapabilities.$inferSelect
export type UserRoleAssignment = typeof userRoleAssignments.$inferSelect
export type PermissionGrant = typeof permissionGrants.$inferSelect
export type PolicyVersion = typeof policyVersions.$inferSelect

// AI agent run log (one row per model run; best-effort writes).
export const agentRuns = pgTable('agent_runs', {
  id: serial('id').primaryKey(),
  agent: varchar('agent', { length: 40 }).notNull(),
  userId: integer('user_id').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  inputSummary: text('input_summary'),
  tools: jsonb('tools'),
  outputSummary: text('output_summary'),
  model: varchar('model', { length: 120 }),
  tokensIn: integer('tokens_in'),
  tokensOut: integer('tokens_out'),
  costUsd: numeric('cost_usd', { precision: 10, scale: 6 }),
  durationMs: integer('duration_ms'),
  status: varchar('status', { length: 20 }).notNull(), // ok | error | blocked
  error: text('error'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Agent suggestions awaiting an admin decision (triage for now).
export const agentSuggestions = pgTable('agent_suggestions', {
  id: serial('id').primaryKey(),
  agent: varchar('agent', { length: 40 }).notNull(),
  submissionId: integer('submission_id').references((): AnyPgColumn => submissions.id, { onDelete: 'cascade' }),
  kind: varchar('kind', { length: 40 }).notNull(),
  payload: jsonb('payload').notNull(),
  status: varchar('status', { length: 20 }).notNull().default('pending'),
  createdBy: integer('created_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  decidedBy: integer('decided_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Daily morning digest written by the digest agent.
export const morningDigests = pgTable('morning_digests', {
  id: serial('id').primaryKey(),
  digestDate: date('digest_date').notNull().unique(),
  content: text('content').notNull(),
  stats: jsonb('stats'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Server-only secrets (e.g. AI gateway API key). No RLS policies and no
// grants for anon/authenticated — only the postgres server role reads this.
export const agentSecrets = pgTable('agent_secrets', {
  id: serial('id').primaryKey(),
  key: varchar('key', { length: 80 }).notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// Earned promotions (Stage 2): rules as data, monthly snapshots + cases.
export const promotionRules = pgTable('promotion_rules', {
  key: varchar('key', { length: 60 }).primaryKey(),
  value: jsonb('value').notNull(),
  label: varchar('label', { length: 160 }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: integer('updated_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
})

export const promotionSnapshots = pgTable('promotion_snapshots', {
  id: serial('id').primaryKey(),
  periodMonth: date('period_month').notNull().unique(),
  metrics: jsonb('metrics').notNull().default([]),
  status: varchar('status', { length: 24 }).notNull().default('dispute_window'),
  snapshotAt: timestamp('snapshot_at', { withTimezone: true }).notNull().defaultNow(),
  disputeUntil: timestamp('dispute_until', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const promotionCases = pgTable('promotion_cases', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references((): AnyPgColumn => users.id, { onDelete: 'cascade' }),
  targetRole: varchar('target_role', { length: 60 }).notNull().references((): AnyPgColumn => roles.key, { onDelete: 'restrict' }),
  source: varchar('source', { length: 20 }).notNull().default('manual'),
  status: varchar('status', { length: 24 }).notNull().default('nominated'),
  snapshotId: integer('snapshot_id').references((): AnyPgColumn => promotionSnapshots.id, { onDelete: 'set null' }),
  assignmentId: integer('assignment_id').references((): AnyPgColumn => userRoleAssignments.id, { onDelete: 'set null' }),
  metrics: jsonb('metrics'),
  gates: jsonb('gates'),
  reason: text('reason'),
  nominatedBy: integer('nominated_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  decidedBy: integer('decided_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  probationEndsAt: timestamp('probation_ends_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export type PromotionRule = typeof promotionRules.$inferSelect
export type PromotionSnapshot = typeof promotionSnapshots.$inferSelect
export type PromotionCase = typeof promotionCases.$inferSelect

// Stage C: off-platform contact guard flags + server-only raw-message secrets + chat sessions.
export const chatContactFlags = pgTable('chat_contact_flags', {
  id: serial('id').primaryKey(),
  messageId: integer('message_id').references((): AnyPgColumn => messages.id, { onDelete: 'set null' }),
  conversationId: integer('conversation_id').references((): AnyPgColumn => conversations.id, { onDelete: 'set null' }),
  direction: varchar('direction', { length: 20 }).notNull(), // staff_to_client | client_to_staff | internal
  kind: varchar('kind', { length: 20 }).notNull(), // phone | email | contact_link | handle
  actorId: integer('actor_id').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  maskedExcerpt: varchar('masked_excerpt', { length: 120 }),
  blocked: boolean('blocked').notNull().default(false),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  reviewedBy: integer('reviewed_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const chatMessageSecrets = pgTable('chat_message_secrets', {
  messageId: integer('message_id').primaryKey().references((): AnyPgColumn => messages.id, { onDelete: 'cascade' }),
  rawContent: text('raw_content').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const chatSessions = pgTable('chat_sessions', {
  token: varchar('token', { length: 64 }).primaryKey(),
  conversationId: integer('conversation_id').notNull().references((): AnyPgColumn => conversations.id, { onDelete: 'cascade' }),
  ticketRef: varchar('ticket_ref', { length: 20 }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export type ChatContactFlag = typeof chatContactFlags.$inferSelect
export type ChatMessageSecret = typeof chatMessageSecrets.$inferSelect
export type ChatSession = typeof chatSessions.$inferSelect

// Stage P: Paystack payment attempts (card/MoMo details are never stored).
export const paystackPayments = pgTable('paystack_payments', {
  id: serial('id').primaryKey(),
  submissionId: integer('submission_id').notNull().references((): AnyPgColumn => submissions.id, { onDelete: 'cascade' }),
  reference: varchar('reference', { length: 100 }).notNull().unique(),
  authorizationUrl: text('authorization_url'),
  accessCode: varchar('access_code', { length: 120 }),
  amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
  amountGhs: numeric('amount_ghs', { precision: 10, scale: 2 }).notNull(),
  expectedGhs: numeric('expected_ghs', { precision: 10, scale: 2 }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull().default('GHS'),
  status: varchar('status', { length: 20 }).notNull().default('pending'), // pending|paid|failed|abandoned|refunded|partially_refunded|expired
  channel: varchar('channel', { length: 40 }),
  feesGhs: numeric('fees_ghs', { precision: 10, scale: 2 }),
  providerTransactionId: bigint('provider_transaction_id', { mode: 'number' }),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  linkExpiresAt: timestamp('link_expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export type PaystackPayment = typeof paystackPayments.$inferSelect

// Group 1: server-side idempotency store. One claimed key per actor/scope for
// 24 hours; the completed response is replayed verbatim on a repeat request.
export const idempotencyKeys = pgTable('idempotency_keys', {
  id: serial('id').primaryKey(),
  actorKey: varchar('actor_key', { length: 128 }).notNull(),
  scope: varchar('scope', { length: 80 }).notNull(),
  idempotencyKey: varchar('idempotency_key', { length: 80 }).notNull(),
  requestHash: varchar('request_hash', { length: 64 }).notNull(),
  status: varchar('status', { length: 16 }).notNull().default('in_progress'), // in_progress | completed
  responseStatus: integer('response_status'),
  responseBody: jsonb('response_body'),
  resourceType: varchar('resource_type', { length: 40 }),
  resourceId: varchar('resource_id', { length: 80 }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export type IdempotencyKey = typeof idempotencyKeys.$inferSelect

// Group 1: one issued receipt per payment (the completing ledger payment).
export const paymentReceipts = pgTable('payment_receipts', {
  id: serial('id').primaryKey(),
  paymentId: integer('payment_id').unique().references((): AnyPgColumn => payments.id, { onDelete: 'cascade' }),
  submissionId: integer('submission_id').notNull().references((): AnyPgColumn => submissions.id, { onDelete: 'cascade' }),
  reference: varchar('reference', { length: 120 }).notNull().unique(),
  pdfSha256: varchar('pdf_sha256', { length: 64 }),
  issuedBy: integer('issued_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export type PaymentReceipt = typeof paymentReceipts.$inferSelect

export type AgentRun = typeof agentRuns.$inferSelect
export type AgentSuggestion = typeof agentSuggestions.$inferSelect
export type MorningDigest = typeof morningDigests.$inferSelect

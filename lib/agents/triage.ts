import { createHash } from 'node:crypto'
import { asc, desc, eq, sql } from 'drizzle-orm'
import { generateObject, jsonSchema } from 'ai'
import { db } from '@/lib/db'
import { agentSuggestions, cannedReplies, submissions, users } from '@/lib/db/schema'
import { computeQuote, loadPricingConfig } from '@/lib/quote'
import { detectIntegrityIssue } from '@/lib/integrity'
import { DEFAULT_CANNED_REPLIES, fillCanned } from '@/lib/canned'
import { agentAvailability, frameData, loadAgentConfig, logRun, makeGatewayModel, UNTRUSTED_RULE, type ServedRef } from '@/lib/agents/shared'
import { logError } from '@/lib/log'

export function clientCodeFor(contact: string | null | undefined, id: number): string {
  const key = contact?.trim() ? contact.trim() : `unknown-${id}`
  return `CL-${createHash('md5').update(key).digest('hex').slice(0, 8).toUpperCase()}`
}

type SuggestionShape = {
  lane: string
  complexity: 'low' | 'medium' | 'high'
  urgency: string
  priceLow: number
  priceHigh: number
  specialistId: number | null
  missingInfo: string[]
  integrityFlag: boolean
  integrityReason: string | null
  draftTemplateTitle: string | null
}

const OUTPUT_SCHEMA = jsonSchema({
  type: 'object',
  properties: {
    lane: { type: 'string', description: 'Service lane/category from the brief' },
    complexity: { type: 'string', enum: ['low', 'medium', 'high'] },
    urgency: { type: 'string', description: 'Deadline urgency in plain words' },
    priceLow: { type: 'number', description: 'Lower end of suggested price range in GHS' },
    priceHigh: { type: 'number', description: 'Upper end of suggested price range in GHS' },
    specialistId: { type: ['number', 'null'], description: 'ID of the suggested specialist from the workload list, or null' },
    missingInfo: { type: 'array', items: { type: 'string' }, description: 'Information still needed from the client' },
    integrityFlag: { type: 'boolean' },
    integrityReason: { type: ['string', 'null'] },
    draftTemplateTitle: { type: ['string', 'null'], description: 'Title of the canned reply template that best fits' },
  },
  required: ['lane', 'complexity', 'urgency', 'priceLow', 'priceHigh', 'specialistId', 'missingInfo', 'integrityFlag', 'integrityReason', 'draftTemplateTitle'],
  additionalProperties: false,
})

/**
 * Run the triage agent for one submission and store a pending suggestion.
 * Never changes the ticket itself — an admin decides via the decide API.
 */
export type TriageTicketOverride = {
  id: number
  ticketId: string
  category: string
  serviceType: string
  title: string | null
  scope: string | null
  urgency: string | null
  briefDetails: string | null
  clientContact: string | null
}

export async function runTriageSuggestion(submissionId: number, opts?: { actorUserId?: number | null; dryRun?: boolean; ticketOverride?: TriageTicketOverride }) {
  const startedAt = Date.now()
  const config = await loadAgentConfig()
  const availability = await agentAvailability(config, 'triage')
  if (!availability.ok) return { ok: false as const, reason: availability.reason || 'unavailable' }

  const modelId = config.agents.triage.model
  const served: ServedRef = { current: modelId }
  const model = await makeGatewayModel(modelId, 'triage', served)
  if (!model) return { ok: false as const, reason: 'no_key' }

  try {
    const ticket = opts?.ticketOverride ?? (await db.select({
      id: submissions.id,
      ticketId: submissions.ticketId,
      category: submissions.category,
      serviceType: submissions.serviceType,
      title: submissions.title,
      scope: submissions.scope,
      urgency: submissions.urgency,
      briefDetails: submissions.briefDetails,
      clientContact: submissions.clientContact,
    }).from(submissions).where(eq(submissions.id, submissionId)).limit(1))[0]
    if (!ticket) return { ok: false as const, reason: 'not_found' }

    const workload = await db.execute(sqlWorkload())
    const specialists = (workload.rows as { id: number; name: string; role: string | null; field: string | null; active_tickets: number }[])

    let templates = DEFAULT_CANNED_REPLIES
    try {
      const rows = await db.select().from(cannedReplies).orderBy(asc(cannedReplies.sort), asc(cannedReplies.id))
      if (rows.length) templates = rows.filter((r) => r.isActive).map((r) => ({ id: r.id, title: r.title, body: r.body }))
    } catch {}

    const briefText = [ticket.title, ticket.serviceType, ticket.scope, ticket.briefDetails].filter(Boolean).join('\n')

    const result = await generateObject({
      model,
      schema: OUTPUT_SCHEMA,
      temperature: 0.2,
      abortSignal: AbortSignal.timeout(25_000),
      prompt: [
        'You are the triage agent for Gemini Nexus, an academic/technical support service. Analyse the brief and return a structured suggestion. You never contact the client and never change anything yourself.',
        UNTRUSTED_RULE,
        'Gemini Nexus offers guidance, structuring, debugging, formatting and study support only — never finished work to submit. If the brief asks for finished work, set integrityFlag true with a one-line reason.',
        'Suggest a specialist only from the workload list (use their exact id), preferring matching field and lower active load. Use null if none fit.',
        'Pick draftTemplateTitle from the template titles given (exact title) or null.',
        '',
        frameData('BRIEF', `Ticket ${ticket.ticketId}\nCategory: ${ticket.category}\nService: ${ticket.serviceType}\nScope: ${ticket.scope || 'not stated'}\nUrgency: ${ticket.urgency || 'not stated'}\n${briefText}`),
        '',
        `Specialists with workload (trusted system data): ${JSON.stringify(specialists)}`,
        `Canned reply template titles (trusted): ${JSON.stringify(templates.map((t) => t.title))}`,
      ].join('\n'),
    })

    const suggestion = result.object as unknown as SuggestionShape
    const validSpecialist = specialists.find((s) => s.id === suggestion.specialistId) || null

    // Deterministic overrides: estimator pricing + integrity detection.
    const pricing = await loadPricingConfig()
    let priceLow = Math.max(0, Number(suggestion.priceLow) || 0)
    let priceHigh = Math.max(0, Number(suggestion.priceHigh) || priceLow)
    let estimatorApplied = false
    const volume = Number.parseInt(String(ticket.scope || '').match(/\d+/)?.[0] || '', 10)
    const laneCategory = pricing.categories.find((c) =>
      c.title.toLowerCase() === String(suggestion.lane || '').toLowerCase()
      || c.id === String(suggestion.lane || '').toLowerCase()
      || c.title.toLowerCase().includes(String(suggestion.lane || '').toLowerCase()),
    )
    if (laneCategory && Number.isFinite(volume) && volume > 0) {
      const quote = computeQuote(pricing, {
        lane: laneCategory.title,
        hours: laneCategory.unit === 'hours' ? volume : null,
        pages: laneCategory.unit === 'hours' ? null : volume,
        deadline: ticket.urgency || undefined,
      })
      priceLow = quote.low
      priceHigh = quote.high
      estimatorApplied = true
    }
    if (priceHigh < priceLow) [priceLow, priceHigh] = [priceHigh, priceLow]

    const integrity = detectIntegrityIssue(briefText)
    const integrityFlag = integrity ? true : suggestion.integrityFlag === true
    const integrityReason = integrity?.reason || suggestion.integrityReason || null

    const template = templates.find((t) => t.title === suggestion.draftTemplateTitle) || null
    const draftReply = template
      ? fillCanned(template.body, {
          clientCode: clientCodeFor(ticket.clientContact, ticket.id),
          ticketId: ticket.ticketId,
          price: Math.round((priceLow + priceHigh) / 2),
          deadline: suggestion.urgency || ticket.urgency || null,
        })
      : null

    const payload = {
      lane: laneCategory?.title || suggestion.lane,
      complexity: ['low', 'medium', 'high'].includes(suggestion.complexity) ? suggestion.complexity : 'medium',
      urgency: suggestion.urgency || ticket.urgency || 'Standard',
      priceLow,
      priceHigh,
      estimatorApplied,
      specialistId: validSpecialist?.id ?? null,
      specialistName: validSpecialist?.name ?? null,
      missingInfo: Array.isArray(suggestion.missingInfo) ? suggestion.missingInfo.slice(0, 8).map((m) => String(m).slice(0, 200)) : [],
      integrityFlag,
      integrityReason,
      draftTemplateTitle: template?.title ?? null,
      draftReply,
    }

    let suggestionId: number | null = null
    if (!opts?.dryRun) {
      const [row] = await db.insert(agentSuggestions).values({
        agent: 'triage',
        submissionId: ticket.id,
        kind: 'triage',
        payload,
        status: 'pending',
        createdBy: opts?.actorUserId ?? null,
      }).returning({ id: agentSuggestions.id })
      suggestionId = row.id
    }

    const usage = (result as { usage?: { inputTokens?: number; outputTokens?: number } }).usage
    await logRun({
      agent: 'triage',
      userId: opts?.actorUserId ?? null,
      inputSummary: `${opts?.dryRun ? 'TEST ' : ''}${ticket.ticketId} · ${ticket.serviceType}`,
      tools: ['read_brief', 'list_specialists_with_workload', 'save_triage_suggestion'],
      outputSummary: `${payload.lane} · ${payload.complexity} · ${payload.specialistName || 'no specialist'} · GHS ${payload.priceLow}–${payload.priceHigh}`,
      model: served.current,
      tokensIn: usage?.inputTokens ?? null,
      tokensOut: usage?.outputTokens ?? null,
      durationMs: Date.now() - startedAt,
      status: 'ok',
    })

    return { ok: true as const, suggestionId, payload }
  } catch (error) {
    logError('Triage agent failed:')
    await logRun({
      agent: 'triage',
      userId: opts?.actorUserId ?? null,
      inputSummary: `submission ${submissionId}`,
      model: served.current,
      durationMs: Date.now() - startedAt,
      status: 'error',
      error: error instanceof Error ? error.message : 'unknown error',
    })
    return { ok: false as const, reason: 'error' }
  }
}

function sqlWorkload() {
  // Open tickets per assignable staff member (specialists + admins/leads).
  return sql`
    select u.id, u.name, u.role, u.field,
      count(s.id) filter (where s.paid_at is null and coalesce(s.status, '') !~* 'delivered|complete|paid|cancel')::int as active_tickets
    from users u
    left join submissions s on s.assigned_to = u.id
    where u.status = 'active' and u.role in ('field_specialist', 'super_admin', 'admin', 'academic_lead', 'it_graphics_lead')
    group by u.id, u.name, u.role, u.field
    order by active_tickets asc, u.name asc`
}

export async function latestTriageSuggestions(submissionId: number, limit = 5) {
  return db.select().from(agentSuggestions)
    .where(eq(agentSuggestions.submissionId, submissionId))
    .orderBy(desc(agentSuggestions.createdAt))
    .limit(limit)
}

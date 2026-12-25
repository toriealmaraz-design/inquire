import { eq } from 'drizzle-orm'
import { generateText, jsonSchema, stepCountIs, tool } from 'ai'
import { db } from '@/lib/db'
import { submissions } from '@/lib/db/schema'
import type { AppUser } from '@/lib/auth'
import { agentAvailability, frameData, loadAgentConfig, logRun, makeGatewayModel, UNTRUSTED_RULE, type ServedRef } from '@/lib/agents/shared'
import { logError } from '@/lib/log'

/**
 * Specialist helper: summarises one ticket's brief into a requirements
 * checklist + missing details. Read-only — it never writes deliverable
 * content for the client and never changes the ticket.
 */
export async function runBriefSummary(input: { submissionId: number; user: AppUser }) {
  const startedAt = Date.now()
  const config = await loadAgentConfig()
  const availability = await agentAvailability(config, 'helper')
  if (!availability.ok) return { ok: false as const, reason: availability.reason || 'unavailable' }

  const modelId = config.agents.helper.model
  const served: ServedRef = { current: modelId }
  const model = await makeGatewayModel(modelId, 'helper', served)
  if (!model) return { ok: false as const, reason: 'no_key' }

  const [ticket] = await db.select({
    id: submissions.id,
    ticketId: submissions.ticketId,
    category: submissions.category,
    serviceType: submissions.serviceType,
    title: submissions.title,
    scope: submissions.scope,
    urgency: submissions.urgency,
    briefDetails: submissions.briefDetails,
    fileUrls: submissions.fileUrls,
    dueAt: submissions.dueAt,
    assignedTo: submissions.assignedTo,
    integrityFlag: submissions.integrityFlag,
    integrityReason: submissions.integrityReason,
  }).from(submissions).where(eq(submissions.id, input.submissionId)).limit(1)

  if (!ticket) return { ok: false as const, reason: 'not_found' }

  const read_brief = tool({
    description: 'Read the ticket brief for this ticket (title, service, scope, deadline urgency, brief text, attached file names). Client contact details are never included.',
    inputSchema: jsonSchema({ type: 'object', properties: {}, additionalProperties: false }) as never,
    execute: async () => ({
      ticketId: ticket.ticketId,
      title: ticket.title,
      service: ticket.serviceType,
      lane: ticket.category,
      scope: ticket.scope,
      urgency: ticket.urgency,
      dueAt: ticket.dueAt,
      brief: frameData('BRIEF', ticket.briefDetails || ''),
      attachments: (ticket.fileUrls || '').split(/\s+/).filter((v) => /^https?:\/\//.test(v)).map((u) => u.split('/').pop()),
      integrityFlag: ticket.integrityFlag,
      integrityReason: ticket.integrityReason,
    }),
  })

  try {
    const result = await generateText({
      model,
      system: [
        'You help a Gemini Nexus specialist prepare to work on a ticket. You are an AI assistant.',
        UNTRUSTED_RULE,
        'Gemini Nexus offers guidance, structuring, debugging, formatting and study support. NEVER produce deliverable content for the client (no essays, dissertation text, completed assignments, full code solutions or anything the client could submit as their own work).',
        'Your only output is a preparation summary for the specialist. Use exactly this structure:',
        'Summary: <2-3 short sentences on what the client needs>',
        'Requirements checklist:',
        '- [ ] <one concrete requirement per line>',
        'Missing details:',
        '- <one missing detail per line, or "- None — brief is complete" if nothing is missing>',
        'Base every item only on the brief from the read_brief tool. Do not invent requirements, dates or prices. If the brief asks for finished work to submit, note that under Missing details as an integrity concern in one line.',
      ].join('\n'),
      tools: { read_brief },
      stopWhen: stepCountIs(3),
      temperature: 0.2,
      maxOutputTokens: 700,
      abortSignal: AbortSignal.timeout(30_000),
      prompt: `Summarise ticket ${ticket.ticketId} for the assigned specialist. Call read_brief first.`,
    })

    const text = result.text.trim()
    if (!text) throw new Error('Empty summary generated')

    const usage = (result as { usage?: { inputTokens?: number; outputTokens?: number } }).usage
    await logRun({
      agent: 'helper',
      userId: input.user.id,
      inputSummary: `${ticket.ticketId} · ${ticket.serviceType}`,
      tools: ['read_brief'],
      outputSummary: text.slice(0, 200),
      model: served.current,
      tokensIn: usage?.inputTokens ?? null,
      tokensOut: usage?.outputTokens ?? null,
      durationMs: Date.now() - startedAt,
      status: 'ok',
    })

    return { ok: true as const, text }
  } catch (error) {
    logError('Brief summary failed:')
    await logRun({
      agent: 'helper',
      userId: input.user.id,
      inputSummary: `${ticket.ticketId}`,
      model: served.current,
      durationMs: Date.now() - startedAt,
      status: 'error',
      error: error instanceof Error ? error.message : 'unknown error',
    })
    return { ok: false as const, reason: 'error' }
  }
}

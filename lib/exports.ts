import { pool } from '@/lib/db'
import { stringChunks, type ZipEntry } from '@/lib/zip'

/**
 * Server-generated data exports. Every column is allow-listed here, which is
 * what keeps password hashes, auth IDs, session tokens and API keys out of
 * files by construction — there is no `select *` anywhere in this module.
 */
export type ExportType =
  | 'tickets'
  | 'quotes'
  | 'clients'
  | 'specialists'
  | 'feedback'
  | 'chat_transcripts'
  | 'audit_log'
  | 'users'

export type ExportFilters = {
  from?: string | null
  to?: string | null
  status?: string | null
  lane?: string | null
  specialist?: string | null
  ids?: number[]
}

export type ExportColumn = { key: string; label: string }

type Meta = {
  label: string
  description: string
  columns: ExportColumn[]
  dateColumn: string
  statusColumn?: string
  laneColumn?: string
  assigneeColumn?: string
  idColumn?: string
}

export const EXPORT_META: Record<ExportType, Meta> = {
  tickets: {
    label: 'Tickets',
    description: 'Every brief, quote, assignment, and payment state.',
    dateColumn: 's.created_at',
    statusColumn: 's.status',
    laneColumn: 's.category',
    assigneeColumn: 's.assigned_to',
    idColumn: 's.id',
    columns: [
      { key: 'ticket_id', label: 'Ticket ID' },
      { key: 'category', label: 'Lane' },
      { key: 'service_type', label: 'Service' },
      { key: 'title', label: 'Title' },
      { key: 'scope', label: 'Scope' },
      { key: 'urgency', label: 'Deadline' },
      { key: 'status', label: 'Status' },
      { key: 'assigned_to_name', label: 'Specialist' },
      { key: 'price_ghs', label: 'Price (GHS)' },
      { key: 'payment_method', label: 'Payment method' },
      { key: 'paid_at', label: 'Paid at' },
      { key: 'due_at', label: 'Due at' },
      { key: 'source', label: 'Source' },
      { key: 'campaign', label: 'Campaign' },
      { key: 'created_at', label: 'Created at' },
    ],
  },
  quotes: {
    label: 'Quotes',
    description: 'Quote snapshots and agreed totals.',
    dateColumn: 's.created_at',
    statusColumn: 's.status',
    laneColumn: 's.category',
    assigneeColumn: 's.assigned_to',
    idColumn: 's.id',
    columns: [
      { key: 'ticket_id', label: 'Ticket ID' },
      { key: 'lane', label: 'Lane' },
      { key: 'hours', label: 'Hours' },
      { key: 'pages', label: 'Pages' },
      { key: 'deadline', label: 'Deadline' },
      { key: 'breakdown', label: 'Breakdown' },
      { key: 'price_ghs', label: 'Agreed total (GHS)' },
      { key: 'quote_sent_at', label: 'Quote sent at' },
      { key: 'created_at', label: 'Created at' },
    ],
  },
  clients: {
    label: 'Clients',
    description: 'One row per client with value and ticket history totals.',
    dateColumn: 's.created_at',
    statusColumn: 's.status',
    laneColumn: 's.category',
    assigneeColumn: 's.assigned_to',
    idColumn: 's.id',
    columns: [
      { key: 'client_code', label: 'Client code' },
      { key: 'client_contact', label: 'Client contact' },
      { key: 'ticket_count', label: 'Tickets' },
      { key: 'total_value_ghs', label: 'Total value (GHS)' },
      { key: 'first_ticket_at', label: 'First ticket' },
      { key: 'last_ticket_at', label: 'Last ticket' },
    ],
  },
  specialists: {
    label: 'Specialists',
    description: 'Workload, completion, and on-time delivery per specialist.',
    dateColumn: 's.created_at',
    assigneeColumn: 's.assigned_to',
    idColumn: 'u.id',
    columns: [
      { key: 'id', label: 'User ID' },
      { key: 'name', label: 'Name' },
      { key: 'email', label: 'Email' },
      { key: 'active_tickets', label: 'Active tickets' },
      { key: 'completed_tickets', label: 'Completed tickets' },
      { key: 'on_time_tickets', label: 'On-time tickets' },
      { key: 'on_time_rate', label: 'On-time rate (%)' },
      { key: 'total_value_ghs', label: 'Specialist fees (GHS)' },
    ],
  },
  feedback: {
    label: 'Feedback',
    description: 'Public testimonials and their moderation status.',
    dateColumn: 'created_at',
    statusColumn: 'status',
    idColumn: 'id',
    columns: [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name' },
      { key: 'role', label: 'Role' },
      { key: 'rating', label: 'Rating' },
      { key: 'body', label: 'Feedback' },
      { key: 'status', label: 'Status' },
      { key: 'created_at', label: 'Created at' },
    ],
  },
  chat_transcripts: {
    label: 'Chat transcripts',
    description: 'Client and agent messages in conversation order.',
    dateColumn: 'm.created_at',
    statusColumn: 'c.status',
    idColumn: 'm.id',
    columns: [
      { key: 'conversation_id', label: 'Conversation ID' },
      { key: 'client_name', label: 'Client' },
      { key: 'client_email', label: 'Client email' },
      { key: 'sender_type', label: 'Sender type' },
      { key: 'sender_name', label: 'Sender name' },
      { key: 'content', label: 'Message' },
      { key: 'read', label: 'Read' },
      { key: 'created_at', label: 'Sent at' },
    ],
  },
  audit_log: {
    label: 'Audit log',
    description: 'Sensitive staff actions with actor, IP, and time.',
    dateColumn: 'created_at',
    idColumn: 'id',
    columns: [
      { key: 'id', label: 'ID' },
      { key: 'actor_email', label: 'Actor' },
      { key: 'actor_role', label: 'Role' },
      { key: 'action', label: 'Action' },
      { key: 'entity', label: 'Entity' },
      { key: 'entity_id', label: 'Entity ID' },
      { key: 'detail', label: 'Detail' },
      { key: 'ip', label: 'IP' },
      { key: 'created_at', label: 'When' },
    ],
  },
  users: {
    label: 'Staff accounts',
    description: 'Staff directory without credentials or auth identifiers. Owner only.',
    dateColumn: 'created_at',
    statusColumn: 'status',
    idColumn: 'id',
    columns: [
      { key: 'id', label: 'User ID' },
      { key: 'name', label: 'Name' },
      { key: 'email', label: 'Email' },
      { key: 'role', label: 'Role' },
      { key: 'status', label: 'Status' },
      { key: 'field', label: 'Field' },
      { key: 'created_at', label: 'Created at' },
      { key: 'onboarded_at', label: 'Onboarded at' },
    ],
  },
}

export const EXPORT_TYPES = Object.keys(EXPORT_META) as ExportType[]

export function filtersFromRequest(request: Request): ExportFilters {
  const params = new URL(request.url).searchParams
  const ids = (params.get('ids') || '')
    .split(',')
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, 500)
  return {
    from: params.get('from'),
    to: params.get('to'),
    status: params.get('status'),
    lane: params.get('lane'),
    specialist: params.get('specialist'),
    ids: ids.length ? ids : undefined,
  }
}

function whereClause(filters: ExportFilters, meta: Meta, startIndex = 1) {
  const clauses: string[] = []
  const params: unknown[] = []
  let index = startIndex

  const isoDate = (value: string | null | undefined) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null)
  const from = isoDate(filters.from)
  const to = isoDate(filters.to)
  if (from) {
    clauses.push(`${meta.dateColumn} >= $${index}::date`)
    params.push(from)
    index++
  }
  if (to) {
    clauses.push(`${meta.dateColumn} < ($${index}::date + interval '1 day')`)
    params.push(to)
    index++
  }
  if (filters.status && meta.statusColumn) {
    clauses.push(`${meta.statusColumn} = $${index}`)
    params.push(filters.status)
    index++
  }
  if (filters.lane && meta.laneColumn) {
    clauses.push(`${meta.laneColumn} = $${index}`)
    params.push(filters.lane)
    index++
  }
  if (filters.ids?.length && meta.idColumn) {
    const ids = filters.ids.map(Number).filter((id) => Number.isInteger(id) && id > 0).slice(0, 500)
    if (ids.length) {
      clauses.push(`${meta.idColumn} = any($${index}::int[])`)
      params.push(ids)
      index++
    }
  }
  if (filters.specialist && meta.assigneeColumn) {
    const numeric = Number(filters.specialist)
    if (Number.isInteger(numeric) && numeric > 0) {
      clauses.push(`${meta.assigneeColumn} = $${index}`)
      params.push(numeric)
    } else {
      clauses.push(`${meta.assigneeColumn} in (select id from users where name ilike $${index} or email ilike $${index})`)
      params.push(`%${filters.specialist}%`)
    }
    index++
  }

  return { sql: clauses.length ? `where ${clauses.join(' and ')}` : '', params }
}

const QUERIES: Record<ExportType, (filters: ExportFilters) => { text: string; values: unknown[] }> = {
  tickets: (filters) => {
    const where = whereClause(filters, EXPORT_META.tickets)
    return {
      text: `select s.ticket_id, s.category, s.service_type, s.title, s.scope, s.urgency, s.status,
        a.name as assigned_to_name, s.price_ghs::text as price_ghs, s.payment_method,
        s.paid_at, s.due_at, s.source, s.campaign, s.created_at
        from submissions s left join users a on a.id = s.assigned_to
        ${where.sql} order by s.created_at desc nulls last`,
      values: where.params,
    }
  },
  quotes: (filters) => {
    const where = whereClause(filters, EXPORT_META.quotes)
    const prefix = where.sql ? `${where.sql} and` : 'where'
    return {
      text: `select s.ticket_id, coalesce(s.quote_lane, s.service_type) as lane,
        s.quote_hours::text as hours, s.quote_pages::text as pages,
        coalesce(s.quote_deadline, s.urgency) as deadline, s.quote_breakdown as breakdown,
        s.price_ghs::text as price_ghs, s.quote_sent_at, s.created_at
        from submissions s
        ${prefix} (s.quote_lane is not null or s.price_ghs is not null)
        order by s.created_at desc nulls last`,
      values: where.params,
    }
  },
  clients: (filters) => {
    const where = whereClause(filters, EXPORT_META.clients)
    return {
      text: `select 'CL-' || upper(substr(md5(coalesce(nullif(trim(s.client_contact), ''), 'unknown-' || s.id)), 1, 8)) as client_code,
        max(s.client_contact) as client_contact, count(*)::int as ticket_count,
        coalesce(sum(s.price_ghs), 0)::text as total_value_ghs,
        min(s.created_at) as first_ticket_at, max(s.created_at) as last_ticket_at
        from submissions s ${where.sql}
        group by 1 order by max(s.created_at) desc nulls last`,
      values: where.params,
    }
  },
  specialists: (filters) => {
    const where = whereClause(filters, EXPORT_META.specialists)
    const extra = where.sql ? `and ${where.sql.replace(/^where /, '')}` : ''
    return {
      text: `select u.id, u.name, u.email,
        count(s.id) filter (where s.paid_at is null and coalesce(s.status, '') !~* 'delivered|complete|paid')::int as active_tickets,
        count(s.id) filter (where s.paid_at is not null)::int as completed_tickets,
        count(s.id) filter (where s.paid_at is not null and s.due_at is not null and s.paid_at <= s.due_at)::int as on_time_tickets,
        coalesce(round(100.0 * count(s.id) filter (where s.paid_at is not null and s.due_at is not null and s.paid_at <= s.due_at)
          / nullif(count(s.id) filter (where s.paid_at is not null and s.due_at is not null), 0), 1), 0)::text as on_time_rate,
        coalesce(sum(s.specialist_fee_ghs) filter (where s.paid_at is not null), 0)::text as total_value_ghs
        from users u left join submissions s on s.assigned_to = u.id
        where u.role = 'field_specialist' ${extra}
        group by u.id, u.name, u.email order by active_tickets desc, u.name`,
      values: where.params,
    }
  },
  feedback: (filters) => {
    const where = whereClause(filters, EXPORT_META.feedback)
    return {
      text: `select id, name, role, rating, body, status, created_at from testimonials ${where.sql} order by created_at desc`,
      values: where.params,
    }
  },
  chat_transcripts: (filters) => {
    const where = whereClause(filters, EXPORT_META.chat_transcripts)
    return {
      text: `select c.id as conversation_id, c.client_name, c.client_email, m.sender_type,
        u.name as sender_name, m.content, m.read, m.created_at
        from messages m join conversations c on c.id = m.conversation_id
        left join users u on u.id = m.sender_id
        ${where.sql} order by m.created_at asc`,
      values: where.params,
    }
  },
  audit_log: (filters) => {
    const where = whereClause(filters, EXPORT_META.audit_log)
    return {
      text: `select id, actor_email, actor_role, action, entity, entity_id, detail, ip, created_at
        from audit_logs ${where.sql} order by created_at desc`,
      values: where.params,
    }
  },
  users: (filters) => {
    const where = whereClause(filters, EXPORT_META.users)
    return {
      text: `select id, name, email, role, status, field, created_at, onboarded_at from users ${where.sql} order by name`,
      values: where.params,
    }
  },
}

export async function fetchExportPage(type: ExportType, filters: ExportFilters, limit: number, offset: number): Promise<Record<string, unknown>[]> {
  const query = QUERIES[type](filters)
  const result = await pool.query(query.text + ` limit $${query.values.length + 1} offset $${query.values.length + 2}`, [...query.values, limit, offset])
  return result.rows as Record<string, unknown>[]
}

export function exportRows(type: ExportType, filters: ExportFilters, batchSize = 500): AsyncGenerator<Record<string, unknown>> {
  return (async function* () {
    let offset = 0
    while (true) {
      const rows = await fetchExportPage(type, filters, batchSize, offset)
      for (const row of rows) yield row
      if (rows.length < batchSize) break
      offset += rows.length
    }
  })()
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function csvLine(values: unknown[]): string {
  return values.map((value) => `"${csvCell(value).replace(/"/g, '""')}"`).join(',')
}

export function csvHeader(type: ExportType): string {
  return csvLine(EXPORT_META[type].columns.map((column) => column.label))
}

export async function* csvChunks(type: ExportType, filters: ExportFilters): AsyncGenerator<Uint8Array> {
  const encoder = new TextEncoder()
  yield encoder.encode(`\ufeff${csvHeader(type)}\r\n`)
  for await (const row of exportRows(type, filters)) {
    yield encoder.encode(`${csvLine(EXPORT_META[type].columns.map((column) => row[column.key]))}\r\n`)
  }
}

export async function* jsonChunks(type: ExportType, filters: ExportFilters): AsyncGenerator<Uint8Array> {
  const encoder = new TextEncoder()
  const columns = EXPORT_META[type].columns
  let first = true
  yield encoder.encode('[')
  for await (const row of exportRows(type, filters)) {
    const picked: Record<string, unknown> = {}
    for (const column of columns) picked[column.key] = row[column.key] ?? null
    yield encoder.encode(`${first ? '\n' : ',\n'}${JSON.stringify(picked)}`)
    first = false
  }
  yield encoder.encode('\n]\n')
}

export async function countExport(type: ExportType, filters: ExportFilters): Promise<number> {
  const query = QUERIES[type](filters)
  // Wrap the source query so grouped exports (clients, specialists) count rows,
  // not groups. Ordering is irrelevant to a count and is stripped first.
  const source = query.text.split(/\sorder by\s/i)[0]
  const result = await pool.query(`select count(*)::int as count from (${source}) counted`, query.values)
  return Number(result.rows[0]?.count ?? 0)
}

export function exportFilename(type: ExportType, format: 'csv' | 'json') {
  return `gemini-nexus-${type.replace(/_/g, '-')}-${new Date().toISOString().slice(0, 10)}.${format}`
}

export function readmeText(filters: ExportFilters, included: ExportType[], generatedAt = new Date()): string {
  const lines = [
    '# Gemini Nexus data export',
    '',
    `Generated: ${generatedAt.toISOString()}`,
    `Filters: ${JSON.stringify(
      Object.fromEntries(Object.entries(filters).filter(([, value]) => !!value)),
    )}`,
    '',
    'Each table has a CSV and a JSON copy with identical allow-listed columns.',
    '',
    '## Security',
    'No password hashes, auth identifiers, session tokens, API keys, bot tokens, push keys, or private settings are included. Exports are generated on the server and logged in the audit trail.',
    '',
  ]
  for (const type of included) {
    const meta = EXPORT_META[type]
    lines.push(`## ${meta.label}`)
    lines.push(meta.description)
    lines.push('')
    lines.push(`Columns: ${meta.columns.map((column) => column.label).join(', ')}`)
    lines.push('')
  }
  return `${lines.join('\n')}\n`
}

export async function* fullArchiveEntries(filters: ExportFilters, includeUsers: boolean): AsyncGenerator<ZipEntry> {
  const types = EXPORT_TYPES.filter((type) => includeUsers || type !== 'users')
  for (const type of types) {
    yield { name: `${type}.csv`, chunks: csvChunks(type, filters) }
    yield { name: `${type}.json`, chunks: jsonChunks(type, filters) }
  }
  yield { name: 'README.md', chunks: stringChunks(readmeText(filters, types)) }
}

import { useEffect, useState } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

export function ExportsSummary() {
  return (
    <main className="p-6">
      <h1 className="text-2xl font-display font-bold text-[var(--gn-ink)] mb-6">Data Exports</h1>

      <Card className="mb-8">
        <h2 className="font-display font-bold text-[var(--gn-ink)] mb-4">Export Options</h2>
        <p className="text-[var(--gn-muted)] mb-4">
          Download CSV or JSON reports for various data categories. Exports are
          rate-limited and generate audit logs.
        </p>

        <div className="space-y-4">
          <Button
            className="rounded-lg bg-[var(--gn-accent)] px-6 py-3 text-sm font-bold text-[var(--gn-bg)] hover:bg-[var(--gn-bg)]/90 transition-colors w-full"
            onClick={() => window.location.href = '/api/admin/exports?type=tickets&format=csv&from=2026-01-01'}
          >
            Download Tickets Export (CSV)
          </Button>

          <Button
            className="rounded-lg bg-[var(--gn-accent)] px-6 py-3 text-sm font-bold text-[var(--gn-bg)] hover:bg-[var(--gn-bg)]/90 transition-colors w-full"
            onClick={() => window.location.href = '/api/admin/exports?type=quotes&format=json'}
          >
            Download Quotes Export (JSON)
          </Button>

          <Button
            className="rounded-lg bg-[var(--gn-accent)] px-6 py-3 text-sm font-bold text-[var(--gn-bg)] hover:bg-[var(--gn-bg)]/90 transition-colors w-full"
            onClick={() => window.location.href = '/api/admin/exports?type=feedback&format=csv'}
          >
            Download Feedback Export (CSV)
          </Button>
        </div>
      </Card>

      <Card className="mb-8">
        <h2 className="font-display font-bold text-[var(--gn-ink)] mb-4">Export Guidelines</h2>
        <ul className="list-disc list-inside text-[var(--gn-muted)] space-y-2">
          <li>Exports are rate-limited to 6 per hour per user session</li>
          <li>Sensitive data (passwords, API keys, session tokens) are excluded by construction</li>
          <li>Each export generates an audit log entry</li>
          <li>CSV files include column headers for easy spreadsheet import</li>
          <li>JSON files are structured with allow-listed columns only</li>
        </ul>
      </Card>

      <Card>
        <h2 className="font-display font-bold text-[var(--gn-ink)] mb-4">Available Export Types</h2>
        <p className="text-[var(--gn-muted)] mb-4">
          <strong>Tickets</strong>: Every brief, quote, assignment, and payment state (17 columns)<br/>
          <strong>Quotes</strong>: Quote snapshots and agreed totals (10 columns)<br/>
          <strong>Clients</strong>: One row per client with value and ticket history totals (6 columns)<br/>
          <strong>Specialists</strong>: Workload, completion, and on-time delivery per specialist (7 columns)<br/>
          <strong>Feedback</strong>: Public testimonials and their moderation status (7 columns)<br/>
          <strong>Chat Transcripts</strong>: Client and agent messages in conversation order (8 columns)<br/>
          <strong>Audit Log</strong>: Sensitive staff actions with actor, IP, and time (11 columns)<br/>
          <strong>Users</strong>: Staff directory without credentials or auth identifiers (Owner only, 11 columns)
        </p>
      </Card>
    </main>
  )
}

'use client'

/**
 * Last-resort boundary if the root layout itself fails (Group 4).
 * Must render its own html/body.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: '#060B14', color: '#F8FAFC', fontFamily: 'system-ui, sans-serif' }}>
        <main style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2.5rem 1.25rem' }}>
          <div style={{ maxWidth: '28rem', textAlign: 'center' }}>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>Something went wrong</h1>
            <p style={{ marginTop: '0.75rem', color: '#CBD5E1', lineHeight: 1.6 }}>
              That page hit a problem on our side. Please try again in a moment.
            </p>
            {error.digest && <p style={{ marginTop: '0.75rem', color: '#94A3B8', fontSize: '0.75rem' }}>Reference: {error.digest}</p>}
            <button
              type="button"
              onClick={reset}
              style={{ marginTop: '1.5rem', minHeight: '44px', padding: '0 1.25rem', borderRadius: '0.75rem', border: 0, background: '#22D3EE', color: '#020617', fontWeight: 700, cursor: 'pointer' }}
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  )
}

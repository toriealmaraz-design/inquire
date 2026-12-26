export default function NotFound() {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-[var(--c1)] px-5 py-10 text-[var(--ice)]">
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-white/[0.06] p-8 text-center shadow-2xl shadow-black/30">
        <p className="text-[11px] font-bold uppercase tracking-[.22em] text-[var(--c4)]">Page not found</p>
        <h1 className="mt-3 text-2xl font-bold tracking-tight">We can’t find that page</h1>
        <p className="mt-3 text-sm leading-6 text-slate-300">
          The link may be old or mistyped. You can start a brief, track an existing one, or talk to us in Live Chat.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <a href="/intake" className="inline-flex min-h-11 items-center rounded-xl bg-cyan-400 px-5 text-sm font-bold text-slate-950 transition hover:bg-cyan-300">
            Start a brief
          </a>
          <a href="/track" className="inline-flex min-h-11 items-center rounded-xl border border-white/15 px-5 text-sm font-bold text-slate-100 transition hover:border-cyan-300/50">
            Track a ticket
          </a>
          <a href="/chat" className="inline-flex min-h-11 items-center rounded-xl border border-white/15 px-5 text-sm font-bold text-slate-100 transition hover:border-cyan-300/50">
            Open Live Chat
          </a>
        </div>
      </div>
    </main>
  )
}

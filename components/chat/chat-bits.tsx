/**
 * Shared chat presentation bits (public /chat + agent messenger), styled
 * after a modern messenger layout but in Gemini Nexus navy/cyan.
 */

/** Outgoing bubble: deep cyan-navy gradient with a soft cyan ring. */
export const SENT_BUBBLE =
  'border border-cyan-300/25 bg-gradient-to-br from-[#0B4A5E] to-[#083344] text-slate-50 shadow-lg shadow-cyan-950/40'

/** Incoming bubble: raised navy panel. */
export const RECEIVED_BUBBLE = 'border border-white/10 bg-[#0F2847] text-slate-100 shadow-md'

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return '?'
  return words.slice(0, 2).map((w) => w[0]?.toUpperCase()).join('')
}

export function InitialsAvatar({ name, className = 'size-11 text-sm' }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br from-cyan-400/25 to-sky-700/40 font-bold text-cyan-100 ring-1 ring-cyan-300/30 ${className}`}
    >
      {initials(name)}
    </span>
  )
}

/** Incoming "typing…" bubble with three bouncing dots. */
export function TypingBubble({ label }: { label: string }) {
  return (
    <div className="flex justify-start" role="status" aria-label={label}>
      <div className={`flex items-center gap-1 rounded-2xl rounded-bl-md px-4 py-3 ${RECEIVED_BUBBLE}`}>
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            aria-hidden="true"
            className="size-2 animate-bounce rounded-full bg-slate-300"
            style={{ animationDelay: `${delay}ms`, animationDuration: '900ms' }}
          />
        ))}
        <span className="sr-only">{label}</span>
      </div>
    </div>
  )
}

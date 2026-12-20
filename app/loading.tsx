"use client"

// Branded loading screen shown during route transitions and while pages suspend.
import { useState } from 'react'

export default function Loading() {
  const [loading, setLoading] = useState(true)

  setTimeout(() => {
    setLoading(false)
  }, 2000)

  if (!loading) {
    return null
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-[#06121d]">
      <div className="relative flex size-24 items-center justify-center">
        <div className="size-24 rounded-full bg-[#1e293b] border-2 border-[#334155] flex items-center justify-center text-sm text-[#94a3b8]">
          <span>●</span>
        </div>
      </div>
      <p className="text-xs font-semibold uppercase tracking-[.3em] text-slate-500 mt-4">Loading...</p>
    </div>
  )
}

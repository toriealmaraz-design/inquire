"use client"

import Link from 'next/link'

/**
 * Legacy intake flow stub.
 * The canonical intake lives at /intake and /intake/brief.
 */
export function IntakeFlow() {
  return (
    <div className="mx-auto max-w-xl rounded-[20px] border border-[rgba(120,208,237,0.22)] bg-[#0A3D4E] p-6 text-[#F2FAFD]">
      <h2 className="font-display text-2xl font-bold tracking-tight">Start a brief</h2>
      <p className="mt-2 text-sm leading-7 text-[#D6EAF2]">
        Use the guided intake to share your request details. We’ll confirm scope and next steps before payment.
      </p>
      <Link
        href="/intake"
        className="mt-5 inline-flex min-h-11 items-center justify-center rounded-[14px] bg-[#34B8E5] px-5 text-sm font-semibold text-[#06222B]"
      >
        Go to intake
      </Link>
    </div>
  )
}

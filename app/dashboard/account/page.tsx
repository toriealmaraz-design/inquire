import { AccountDeletePanel } from '@/components/account-delete'

export const metadata = { title: 'Account | Gemini Nexus' }

/** Self-service account page (Group 2): download your data or delete your account, inside the app. */
export default function AccountPage() {
  return (
    <main className="min-h-screen bg-[#060B14] px-5 py-10 text-[#F8FAFC]">
      <div className="mx-auto w-full max-w-3xl">
        <a href="/dashboard" className="text-sm font-semibold text-cyan-300 hover:underline">← Back to your dashboard</a>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">Your account</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
          Download a copy of your data at any time, or close your account here. Deletion is available inside the
          app — you never need to message us to request it.
        </p>
        <div className="mt-6">
          <AccountDeletePanel />
        </div>
      </div>
    </main>
  )
}

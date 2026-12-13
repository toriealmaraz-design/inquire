import { IntakeForm } from '@/components/intake-form'

type Track = 'academic' | 'media' | 'systems'

export const metadata = { title: 'Start a brief | Gemini Nexus' }

export default async function IntakePage({ searchParams }: { searchParams: Promise<{ track?: string | string[] }> }) {
  const params = await searchParams
  const requestedTrack = Array.isArray(params.track) ? params.track[0] : params.track
  const initialTrack: Track = requestedTrack === 'media' || requestedTrack === 'systems' ? requestedTrack : 'academic'
  return <IntakeForm initialTrack={initialTrack} />
}

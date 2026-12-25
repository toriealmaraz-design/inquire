import {
  clampVolume,
  isDeadlineId,
  isLaneId,
  laneById,
  type DeadlineId,
  type LaneId,
} from './data'

export type BriefDraft = {
  name: string
  contact: string
  lane: LaneId
  volume: number
  deadline: DeadlineId
  notes: string
  discount: boolean
}

export type BriefSeed = Partial<BriefDraft>

export const MAX_FILE_BYTES = 15 * 1024 * 1024
export const ACCEPTED_FILE_TYPES =
  '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.png,.jpg,.jpeg,.webp,.txt'

const ACCEPTED_EXTENSIONS = new Set(ACCEPTED_FILE_TYPES.split(','))
const DRAFT_KEY = 'gn_brief_draft_v1'
const REF_KEY = 'inquire_ref'
const REF_DAYS = 30

export function emptyBriefDraft(): BriefDraft {
  return {
    name: '',
    contact: '',
    lane: 'research',
    volume: laneById('research').defaultVolume,
    deadline: 'standard',
    notes: '',
    discount: false,
  }
}

function sanitizeDraft(value: unknown): BriefDraft {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const fallback = emptyBriefDraft()
  const lane = isLaneId(raw.lane) ? raw.lane : fallback.lane
  const volume =
    typeof raw.volume === 'number' && Number.isFinite(raw.volume)
      ? clampVolume(raw.volume)
      : laneById(lane).defaultVolume
  return {
    name: typeof raw.name === 'string' ? raw.name.slice(0, 60) : fallback.name,
    contact: typeof raw.contact === 'string' ? raw.contact.slice(0, 50) : fallback.contact,
    lane,
    volume,
    deadline: isDeadlineId(raw.deadline) ? raw.deadline : fallback.deadline,
    notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 1200) : fallback.notes,
    discount: raw.discount === true,
  }
}

export function loadBriefDraft(): BriefDraft {
  if (typeof window === 'undefined') return emptyBriefDraft()
  try {
    const saved = window.localStorage.getItem(DRAFT_KEY)
    return saved ? sanitizeDraft(JSON.parse(saved)) : emptyBriefDraft()
  } catch {
    return emptyBriefDraft()
  }
}

export function saveBriefDraft(draft: BriefDraft) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {}
}

export function clearBriefDraft() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(DRAFT_KEY)
  } catch {}
}

export function applyBriefSeed(base: BriefDraft, seed?: BriefSeed): BriefDraft {
  if (!seed) return sanitizeDraft(base)
  const lane = isLaneId(seed.lane) ? seed.lane : base.lane
  const laneChanged = seed.lane !== undefined && lane !== base.lane
  const volume =
    seed.volume !== undefined
      ? clampVolume(seed.volume)
      : laneChanged
        ? laneById(lane).defaultVolume
        : clampVolume(base.volume)
  return sanitizeDraft({
    name: seed.name !== undefined ? seed.name : base.name,
    contact: seed.contact !== undefined ? seed.contact : base.contact,
    lane,
    volume,
    deadline: seed.deadline !== undefined && isDeadlineId(seed.deadline) ? seed.deadline : base.deadline,
    notes: seed.notes !== undefined ? seed.notes : base.notes,
    discount: seed.discount !== undefined ? seed.discount : base.discount,
  })
}

export function isAcceptedFileName(name: string): boolean {
  const dot = name.lastIndexOf('.')
  return dot >= 0 && ACCEPTED_EXTENSIONS.has(name.slice(dot).toLowerCase())
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function buildTicketTitle(draft: BriefDraft): string {
  const firstLine = draft.notes
    .trim()
    .split(/\r?\n/)[0]
    ?.replace(/\s+/g, ' ')
    .trim()
  return (firstLine || `${laneById(draft.lane).label} brief`).slice(0, 100)
}

/** Persist a ?ref= code the same way /intake does so attribution survives navigation. */
export function captureReferralFromLocation(): string {
  if (typeof window === 'undefined') return ''
  const raw = new URLSearchParams(window.location.search).get('ref')
  if (!raw || !/^[A-Za-z0-9]{4,20}$/.test(raw)) return readReferralCode()
  const code = raw.toUpperCase()
  try {
    window.localStorage.setItem(REF_KEY, JSON.stringify({ code, at: Date.now() }))
  } catch {}
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${REF_KEY}=${encodeURIComponent(code)}; Max-Age=${REF_DAYS * 86_400}; Path=/; SameSite=Lax${secure}`
  return code
}

export function readReferralCode(): string {
  if (typeof window === 'undefined') return ''
  try {
    const cookie = document.cookie
      .split('; ')
      .find((item) => item.startsWith(`${REF_KEY}=`))
      ?.split('=')
      .slice(1)
      .join('=')
    if (cookie) {
      const decoded = decodeURIComponent(cookie)
      if (/^[A-Za-z0-9]{4,20}$/.test(decoded)) return decoded.toUpperCase()
    }
  } catch {}
  try {
    const saved = JSON.parse(window.localStorage.getItem(REF_KEY) || 'null') as
      | { code?: unknown; at?: unknown }
      | null
    if (
      saved &&
      typeof saved.code === 'string' &&
      /^[A-Za-z0-9]{4,20}$/.test(saved.code) &&
      typeof saved.at === 'number' &&
      Date.now() - saved.at < REF_DAYS * 86_400_000
    ) {
      return saved.code.toUpperCase()
    }
  } catch {}
  return ''
}

export type Track = 'academic' | 'media' | 'systems'
export type LaneId = 'research' | 'slides' | 'code'
export type DeadlineId = 'standard' | 'soon' | 'urgent'
export type ProofTab = 'research' | 'slides' | 'code'

export type LanePreset = {
  label: string
  volume: number
  note: string
}

export type Lane = {
  id: LaneId
  label: string
  blurb: string
  priceLabel: string
  rate: number
  unit: string
  defaultVolume: number
  turnaround: string
  track: Track
  modalLabel: string
  proofTab: ProofTab
  presets: readonly LanePreset[]
}

export type Deadline = {
  id: DeadlineId
  label: string
  pillLabel: string
  shortLabel: string
  apiLabel: string
  multiplier: number
}

export const VOLUME_MIN = 1
export const VOLUME_MAX = 200

export const LANES: readonly Lane[] = [
  {
    id: 'research',
    label: 'Research coaching',
    blurb: 'Clearer arguments, cleaner evidence, better structure.',
    priceLabel: 'From GHS 8 / page',
    rate: 8,
    unit: 'pages',
    defaultVolume: 8,
    turnaround: '3–5 days',
    track: 'academic',
    modalLabel: 'Research coaching · From GHS 8/page',
    proofTab: 'research',
    presets: [
      { label: 'Thesis Outline', volume: 10, note: 'Thesis outline & chapter structure coaching' },
      { label: 'APA Cleanup', volume: 15, note: 'APA bibliography & citation audit' },
      { label: 'Methodology Review', volume: 6, note: 'Methodology critique & clarity feedback' },
    ],
  },
  {
    id: 'slides',
    label: 'Presentations and visuals',
    blurb: 'Slides and documents that land with your audience.',
    priceLabel: 'From GHS 12 / slide',
    rate: 12,
    unit: 'slides',
    defaultVolume: 10,
    turnaround: '2–4 days',
    track: 'media',
    modalLabel: 'Presentations & visuals · From GHS 12/slide',
    proofTab: 'slides',
    presets: [
      { label: 'Slide Polish', volume: 12, note: 'Defense slide deck polish & visual hierarchy' },
      { label: 'Pitch Deck', volume: 10, note: 'Pitch deck layout & data charts' },
      { label: 'Poster Layout', volume: 5, note: 'Academic poster / summary layout' },
    ],
  },
  {
    id: 'code',
    label: 'Technical debugging',
    blurb: 'Unblock the build and understand the fix.',
    priceLabel: 'From GHS 30 / hour',
    rate: 30,
    unit: 'hours',
    defaultVolume: 2,
    turnaround: '24–72 hours',
    track: 'systems',
    modalLabel: 'Technical debugging · From GHS 30/hr',
    proofTab: 'code',
    presets: [
      { label: 'Bug Triage', volume: 2, note: 'Bug triage & error stack trace walkthrough' },
      { label: 'API / Build Fix', volume: 3, note: 'Next.js / API route or database query fix' },
      { label: 'Data Script Debug', volume: 2, note: 'Python / R data script debugging' },
    ],
  },
]

export const DEADLINES: readonly Deadline[] = [
  {
    id: 'standard',
    label: 'Standard · 3–5 days',
    pillLabel: 'Standard · 3–5 days',
    shortLabel: 'Base',
    apiLabel: 'Standard',
    multiplier: 1,
  },
  {
    id: 'soon',
    label: 'Soon · 1–2 days',
    pillLabel: 'Soon · +25%',
    shortLabel: '+25%',
    apiLabel: 'Soon',
    multiplier: 1.25,
  },
  {
    id: 'urgent',
    label: 'Rush · <12 hrs',
    pillLabel: 'Rush · +50%',
    shortLabel: '+50%',
    apiLabel: 'Rush',
    multiplier: 1.5,
  },
]

export function isLaneId(value: unknown): value is LaneId {
  return value === 'research' || value === 'slides' || value === 'code'
}

export function isDeadlineId(value: unknown): value is DeadlineId {
  return value === 'standard' || value === 'soon' || value === 'urgent'
}

export function laneById(id: LaneId): Lane {
  return LANES.find((lane) => lane.id === id) ?? LANES[0]
}

export function deadlineById(id: DeadlineId): Deadline {
  return DEADLINES.find((deadline) => deadline.id === id) ?? DEADLINES[0]
}

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return VOLUME_MIN
  return Math.min(VOLUME_MAX, Math.max(VOLUME_MIN, Math.round(value)))
}

export function estimateGhs(input: {
  lane: LaneId
  volume: number
  deadline: DeadlineId
  discount: boolean
}): number {
  const lane = laneById(input.lane)
  const deadline = deadlineById(input.deadline)
  const volume = clampVolume(input.volume)
  return Math.round(lane.rate * volume * deadline.multiplier * (input.discount ? 0.9 : 1))
}

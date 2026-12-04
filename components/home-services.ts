/** Public service names shared by the homepage estimator and pricing lanes. */
export const homeServices = [
  { id: 'academic', name: 'Academic & research', presetId: 'research', track: 'academic' },
  { id: 'media', name: 'Visual media', presetId: 'slides', track: 'media' },
  { id: 'systems', name: 'Technical systems', presetId: 'code-fix', track: 'systems' },
] as const

export type HomeService = (typeof homeServices)[number]

/**
 * Integrity review signals: brief text that appears to ask for complete
 * finished work to submit as the client's own. This only FLAGS the ticket
 * for an admin to review — briefs are never auto-rejected.
 */

const RULES: { reason: string; pattern: RegExp }[] = [
  {
    reason: 'Asks for complete finished work',
    pattern: /\b(write|complete|do|prepare|produce|create|finish)\b[^\n.]{0,40}\b(whole|entire|complete|full)\s+(dissertation|thesis|assignment|essay|project|work|thing)\b/i,
  },
  {
    reason: 'Asks for complete finished work',
    pattern: /\b(write|complete|do|prepare|produce|finish)\s+(my|the|a|an)\s+(dissertation|thesis|assignment|essay|homework|coursework|project)\b/i,
  },
  {
    reason: 'Asks for complete finished work',
    pattern: /\b(write|do|complete|finish)\s+(it|this|everything|all of it)\s+for me\b/i,
  },
  {
    reason: 'Asks for complete finished work',
    pattern: /\b(assignment|dissertation|thesis|essay|project)\s+(done|written|completed)\s+for me\b/i,
  },
  {
    reason: 'Asks for a ghostwritten piece',
    pattern: /\bghostwrit(e|ing|er|ten)\b/i,
  },
  {
    reason: "Asks to submit work as the client's own",
    pattern: /\b(submit|pass off|present|hand in)\b[^\n.]{0,40}\bas (my|your) own\b/i,
  },
  {
    reason: "Asks to submit work as the client's own",
    pattern: /\bto submit (it|this|the work)?\s*as (my|your) own\b/i,
  },
  {
    reason: 'Asks for ready-made work to submit',
    pattern: /\bready[- ]made\b[^\n.]{0,40}\b(submit|submission|assignment|essay|dissertation)\b/i,
  },
]

export function detectIntegrityIssue(text: string): { reason: string } | null {
  const sample = text.slice(0, 8000)
  for (const rule of RULES) {
    if (rule.pattern.test(sample)) return { reason: rule.reason }
  }
  return null
}

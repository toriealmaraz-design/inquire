/**
 * Referral share-kit copy. Guidance-only wording — no claims that Nexus
 * completes work for submission, and no earnings promises.
 */

export const WHATSAPP_SHARE_TEMPLATE =
  'Hi! I use Gemini Nexus for study support — guidance, structuring, debugging and formatting help to strengthen my own work. You can get a free GHS quote here: {{link}}'

export const TIKTOK_SHARE_CAPTION =
  'Study support, the honest way. Guidance, structuring, debugging & formatting help from Gemini Nexus — get a free GHS quote via my link: {{link}} #Ghana #StudyTips #StudentLife'

export function fillShareTemplate(template: string, link: string): string {
  return template.replace(/\{\{\s*link\s*\}\}/g, link)
}

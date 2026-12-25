/**
 * Referral programme rules + integrity policy versions. Client-safe
 * constants shared by the onboarding wizard and server validation.
 * Bump the versions when the published wording changes materially.
 */

export const REFERRAL_RULES_VERSION = '2026-09'
export const INTEGRITY_POLICY_VERSION = '2026-09'

export const REFERRAL_RULES: string[] = [
  'Joining Gemini Nexus is free. There are no sign-up fees, deposits or purchases to become a referrer or a worker.',
  'Commission is earned only on real, paid client work. Inviting people alone never earns commission.',
  'No self-referral: you cannot earn commission on your own briefs, or on briefs from accounts that share your phone number or payout number. Suspected cases are paused for admin review instead of being paid automatically.',
  'We offer guidance, structuring, debugging, formatting and study support. Never promise clients that we will complete finished work for them to submit as their own.',
  'Share your link honestly. Do not promise specific earnings, prices or delivery dates.',
  'Payouts are made by Mobile Money after a job has been paid and cleared.',
  'Misusing referrals (fake briefs, misleading claims, account sharing) can lead to suspension.',
  'Referral commission tiers: Level 1 (direct referral) earns 15% of the referred client\'s first paid job commission. Level 2 (referred-by referral) earns 8% when a client referred by your referral refers another client. Level 3 (chain referral) earns 5% when a Level-2 referral refers a client. Commissions are paid after the referred work is completed and payment is confirmed.',
]

export const INTEGRITY_POLICY_TEXT =
  'I understand that Gemini Nexus offers guidance, structuring, debugging and formatting support — not finished work for clients to submit as their own. I will not produce complete essays, dissertations or assignments for submission, and I will flag requests that ask for this.'

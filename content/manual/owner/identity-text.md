---
title: Emails, names, password resets and account deletion
audience: owner
last_reviewed: 2026-12-08
order: 23
---

# Emails, names, password resets and account deletion

## Emails

Email addresses are trimmed and lower-cased before they are saved or compared — at sign-in, sign-up, in the application linking your sign-in to your profile, on brief contacts, and in sign-in throttling. “User@Example.com ”, “user@example.com” and “USER@EXAMPLE.COM” are the same address everywhere.

Accounts are linked to sign-ins by **auth id only**. A matching email never attaches a session to an existing profile on its own. (Older deployments should run the duplicate-report queries at the top of SQL §27 first and merge any colliding accounts onto the surviving auth id before applying the rest.)

## Names and free text

Names and free text accept apostrophes, hyphens, accents, spaces and non-Latin characters (for example O'Brien, Nkrumah-Mensah, José). Receipt PDFs print accented service text using the built-in Helvetica WinAnsi encoding; characters outside that set (such as emoji) are replaced rather than breaking the document, and receipts never print client names. CSV exports neutralise spreadsheet formula injection: text cells starting with `=`, `+`, `-` or `@` are prefixed with a quote so Excel and Sheets treat them as text. JSON exports are unaffected.

## Password resets

“Forgot your password?” on the sign-in screen sends a reset link. The response is the same whether or not an account exists for that email, and requests are rate-limited. The link is single-use and expires (Supabase Auth defaults), and it opens on any device or in an in-app browser: the reset landing verifies the token on the server, then asks for a new password. Changing the password ends every other session for the account. An expired or already-used link lands on sign-in with plain instructions for requesting a fresh one.

One dashboard step is required for the any-device behaviour: in Supabase, under **Authentication → Email Templates → Reset Password**, set the link to `{{ .SiteURL }}/auth/reset?token_hash={{ .TokenHash }}&type=recovery`, and make sure your site URL is in **Authentication → URL Configuration** redirect URLs. Without that template change, links still work in the same browser through the standard code flow.

## Deleting an account

Anyone signed in can open **Account and data** from the dashboard sign-out area (also at `/dashboard/account`) and:

1. Download their data first (profile, roles, payout destination and payout/ticket history as JSON).
2. See plain blockers if deletion is not yet possible — open tickets still assigned to them, or unpaid earnings still waiting. Both must be cleared by the team first.
3. Type DELETE to close the account. All sessions end immediately, the profile and payout destination are anonymized, ticket assignments are unlinked, and the auth identity is removed where the service key is configured.

Amounts on tickets and the audit trail are kept, with personal details removed, because the business must retain its financial records. Deletion is available entirely inside the app.

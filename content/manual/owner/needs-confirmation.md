---
title: Needs owner confirmation
audience: owner
last_reviewed: 2026-12-06
order: 14
---

# Needs owner confirmation

These points could not be fully verified from the code alone. Please confirm or correct them:

1. **MoMo number confirmation:** the wizard currently confirms payout numbers by double-entry (type twice). Real SMS test-code confirmation needs an SMS provider — not currently configured.
2. **Backup date:** the Exports backup card shows the date from the `SUPABASE_LAST_BACKUP_AT` environment variable. Confirm who sets it and how often, or we should change the card copy.
3. **Upline override default:** currently off for new accruals. Confirm you want it off (regulatory caution) or on.
4. **Rate caps:** referrer commission cap 25% and specialist fee cap 70% were chosen as defaults in earlier builds — confirm or adjust in Settings.
5. **Chat retention:** chat transcripts never auto-expire in the current setup (only files expire after 7 days by default). Confirm whether chat text should also be retention-anonymized with closed tickets.
6. **Digest delivery defaults:** the morning digest emails/WhatsApps only when those toggles and recipients/webhook are set in Settings — confirm the intended recipients.

---
title: Troubleshooting
audience: owner
last_reviewed: 2026-12-07
order: 11
---

# Troubleshooting

## “I can't see a tab”

Tabs are capability-gated, not missing. Common causes: you're signed in as a **specialist** (only Overview + My tickets), or **admin** trying to open owner-only items (permanent delete, staff export, Agents key/switches). Check the Audit log for who changed your role, or ask the owner to confirm your role in People.

## “Export failed”

Exports are rate-limited to **6 per hour per account** — wait and retry. Long ranges export slowly by design (streamed). If it fails repeatedly, narrow the date range and check the Audit log for the attempt.

## “A number looks wrong”

1. Confirm the date range (Reports defaults to the last 8 weeks).
2. Remember refunds/disputes are excluded from revenue.
3. Margin uses stored snapshots — if a price was edited, margin follows the **current** ticket fields; check the ticket drawer for price, payout and commissions.
4. Sources show “Direct” for briefs submitted without tracking parameters.

## “Client can't find their ticket”

Ask for the exact ticket number from their confirmation (format `AC-2610-001`) and use **Track** on the public site, or search it in the dashboard ticket search. If they submitted through the AI chat, the ticket link was shown in the chat — search by the contact detail they used.

## “The copilot/digest says unavailable”

Check Agents tab: is at least one provider key configured (Env or Saved chip)? Use **Test key** on the provider row to see the provider's own error. Kill switch off? Monthly cap reached? Agent toggled on? If a row says “Saved keys need re-entry”, the server encryption key changed — set AI_ENCRYPTION_KEY back, redeploy, or paste the keys again (see Settings reference → AI keys). The dashboard itself keeps working regardless.

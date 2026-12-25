---
title: Reports, sources, margin, exports & data tools
audience: owner
last_reviewed: 2026-12-06
order: 7
---

# Reports, exports and data tools

## Reports (Reports tab)

- **Weekly revenue / conversion / turnaround** with a date picker and CSV export.
- **Sources:** briefs, quotes accepted, paid jobs and revenue per intake source (`utm_source`, agent referral, or Direct) and per campaign (`utm_campaign`), with a bar chart per source. Set links like `yoursite.com/intake?utm_source=tiktok&utm_campaign=launch-week` to feed it.
- **Repeat clients:** new vs returning clients per month (by first-ever brief) and lifetime paid value per anonymized client code.
- **Margin:** net margin (price − specialist payout − commissions) per ticket, per lane and per specialist; CSV per ticket.
- **Specialist payouts:** unpaid fees by week with Mark paid + CSV.
- **Client satisfaction:** average 1–5 rating per specialist and per lane, plus latest comments.

Refunded/disputed amounts are excluded from all revenue figures.

## Exports (Exports tab)

Server-generated **CSV or JSON** per table: Tickets, Quotes, Clients, Specialists, Feedback, Chat transcripts, Audit log — and **Staff accounts (owner only)**. “Export everything” downloads one ZIP with a CSV + JSON per table and a README listing columns and export time. Columns are allow-listed in code, so password hashes, auth IDs, session tokens, API keys, bot tokens and payout numbers **cannot** appear. Exports are rate-limited (6 per hour per account), streamed, and every download is audit-logged with who/when/IP. Filters: date range, status, lane, specialist, selected tickets.

## Deleting a client's data

Clients tab → **Delete data** → type the client code to confirm. Contact details, brief text, titles, handoff notes and rating comments are erased/anonymized; ticket numbers, prices, statuses and dates stay, so aggregates still add up. The action is audit-logged with the code only.

## Retention setting

Settings → Workflow → **Anonymize closed tickets after (months)**. The weekly cleanup automatically anonymizes contact + brief text on closed tickets older than that, keeping aggregates.

## Consent log

Every brief stores when the client accepted the Terms/Privacy Policy and which version (`consent_at`, `consent_version` — see the ticket drawer). The current version is defined in code (`lib/consent.ts`); bump it when the pages change materially.

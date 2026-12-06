---
title: Settings reference
audience: owner
last_reviewed: 2026-12-06
order: 9
---

# Settings reference

Settings → Pricing & alerts (owner/admin). One line per setting:

- **Commission %** — default agent/referrer commission on paid jobs (per-person overrides can replace it within caps).
- **Contact handles** (WhatsApp, Telegram, Instagram, Snapchat, email) — shown to admins for reaching the owner; WhatsApp number also powers client handoff links.
- **Logo / favicon** — site-wide branding uploads.
- **Lane rates** — low/high GHS per unit for each service lane; drives every quote.
- **Level multipliers** — Diploma/Undergraduate/Master's/Doctoral price factors.
- **Deadline multipliers** — Early booking 0.9 · Standard 1.0 · 48h 1.1 · Priority 24h 1.25 · Emergency 1.5 (defaults).
- **Citation audit fee** — flat GHS added when a quote includes citation audit.
- **Max volume** — caps quote size per ticket (default 20).
- **Deadline warnings 24h / 6h** — which automated alerts are generated.
- **Email alerts + recipients** — who gets deadline/digest email (needs SMTP configured server-side).
- **WhatsApp alerts + webhook URL** — posts alerts to your webhook endpoint.
- **Weekly digest** — include the weekly summary in notifications.
- **Revision rounds included free** — beyond this, tickets show “Extra rounds requested”.
- **Anonymize closed tickets after (months)** — retention sweep in the weekly cleanup.
- **Max referrer commission per person (%)** — cap for People-tab rate overrides (default 25).
- **Max specialist rate per person (% of price)** — cap for default fee suggestions (default 70).
- **Upline override** — 15%-of-margin second-level commission; off by default (regulatory caution).

Agents tab settings (separate): AI API key (owner only, stored server-side), global kill switch, monthly spend cap (USD), per-agent on/off + model.

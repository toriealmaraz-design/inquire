---
title: Settings reference
audience: owner
last_reviewed: 2026-12-07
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
- **Max deliverable file / per ticket (MB)** — specialist upload caps (defaults 25 / 100).
- **Delete files after sign-off / approval (days)** — deliverable retention sweep (defaults 30 / 60); expired records remain as a text manifest.
- **Flag reviews waiting longer than (hours)** — highlights submissions waiting too long in the review queue (default 48).
- **Storage plan limit (GB)** — 0 = auto (Supabase free 1 GB / R2 free 10 GB) for storage-health warnings.

Agents tab settings (separate): AI provider keys (owner only — Google AI Studio, Groq, Mistral, OpenRouter, NVIDIA), global kill switch, monthly spend cap (USD), per-agent on/off + model, and the copilot tier cap.

## AI keys and free models

- **Free only.** Every agent runs on free-tier models. If a paid model id is typed into a model box, saving replaces it with that agent's free default. OpenRouter accepts only model ids ending in `:free`.
- **Saving a key.** Paste a provider key in its row and choose **Save key**. Keys are encrypted on the server (AES-256-GCM) and only the last 4 characters are ever shown. You can save several keys per provider — the gateway rotates through them and fails over to the next provider when one is rate-limited or down.
- **Test key.** Paste a key and choose **Test key** to check it live without saving, or test the first saved key. A failed test shows the provider's error (never the key).
- **Env-var keys.** Instead of the vault you can set free keys as server env vars (for example `GROQ_API_KEY`, or comma-separated pools like `AI_KEYS_GROQ`). Env keys are tried first and show as “Env” chips; they cannot be removed from the dashboard.
- **Encryption key (AI_ENCRYPTION_KEY).** Vault encryption needs this env var set (any long random string) plus a redeploy. Without it, saving keys is refused with an explanation and env-var keys still work.
- **Rotating keys.** Save the new key, test it, then remove the old chip (the × on its “Saved” chip). To roll back, save the old key again.
- **“Saved keys need re-entry”.** This appears when AI_ENCRYPTION_KEY was changed or removed, so previously saved keys can no longer be decrypted (by design — they are not recoverable). Set the correct encryption key and redeploy, or paste the provider keys again and re-save them. Nothing crashes meanwhile: env keys keep working and agents without any key stay in built-in FAQ mode.
- **Removing everything.** “Remove saved” deletes that provider's vault keys. The legacy single gateway key from older versions is ignored by the new gateway — re-enter keys per provider.
- **Monthly spend cap.** Free models estimate $0, so the cap only bites if legacy paid estimates exist in the run log. The global kill switch still pauses every agent instantly.
- **Daily token cap.** Bounds total tokens (all agents, GMT day) in the Agents tab; agents report unavailable once reached. 0 = no cap. See **AI agents & the free gateway** in this manual.
- **Copilot tier cap.** Read = answers only. Draft = also draft replies and status proposals on own tickets (specialists). Act = also assign/status proposals for confirmation (admins/owner). No tier can delete, export, refund, change settings, send messages, or run payouts.

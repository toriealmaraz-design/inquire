---
title: Quotes and pricing
audience: owner
last_reviewed: 2026-12-06
order: 3
---

# Quotes and pricing

## How a price is built

Every quote uses the same formula everywhere (public estimator, intake, quote builder):

**rate × volume × level × deadline multiplier + citation audit**

- **Lanes (rates per unit):** Proofreading & Formatting (pages, GHS 8–14), Code Debugging (hours, 35–55), Data Analysis (hours, 30–48), Slide Deck Design (slides, 12–20), Study Guide Preparation (modules, 18–30).
- **Volume:** pages, hours, slides or modules as the client scoped.
- **Level multipliers:** Diploma 0.9 · Undergraduate 1.0 · Master's 1.2 · Doctoral 1.4.
- **Deadline multipliers:** Early booking (>72h) 0.9 · Standard 1.0 · 48 hours 1.1 · Priority 24 hours 1.25 · Emergency (<6h) 1.5.
- **Citation audit:** flat fee (default GHS 15) when included.

The quote shows a low–high range; the **agreed total is the midpoint**, rounded to whole GHS. The breakdown is stored on the ticket as a snapshot, so later Settings changes don't rewrite history.

## Changing prices

Settings → Pricing & alerts: lane rates, level multipliers, deadline multipliers, citation-audit fee and max volume are editable without code changes. Saving reprices the **whole site immediately** — the public estimator, the homepage teaser and the admin quote builder all read the same saved config (`/api/pricing`).

## Margin guardrail

A quote or assignment is blocked when specialist fee + commissions would exceed the price. The drawer shows the live net margin: **price − specialist payout − commissions**. Set the specialist payout in the ticket drawer (Specialist payout section) — if the worker has a per-person specialist rate, it is pre-filled as a default at assign time.

## Where to click

- **Build a quote:** ticket drawer → Quote builder → pick lane, size and deadline → Save (or Save & mark sent).
- **Copy/send the wording:** drawer → Canned replies → "Quote sent" template → Copy, then paste it into Live Chat.
- **Change rates:** Settings → Pricing & alerts → lane rates / deadlines → Save settings.

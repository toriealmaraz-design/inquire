---
title: AI agents & the free gateway
audience: owner
last_reviewed: 2026-12-07
order: 16
---

# AI agents & the free gateway

All AI features run through one gateway on **free tiers only** (GHS 0): Google AI Studio, Groq, Mistral, OpenRouter (`:free` models only) and NVIDIA NIM. (Cerebras is excluded: it now offers only card-gated trial credits, not a free tier.) Keys are saved per provider in the Agents tab (encrypted, last-4 shown) or supplied as server env vars; see **Settings reference → AI keys**.

## The agents

- **Intake** — the public chat widget: services, estimator-backed quotes, draft briefs, handoff to a human. Client text is always treated as untrusted data, and prices come only from the estimator tool.
- **Triage** — on each new brief, suggests lane, price range (estimator-checked), specialist and a draft reply for an admin to accept or dismiss. Contact details never enter the suggestion.
- **Copilot** — the dashboard assistant. Answers come from tools and the manual (it says “I couldn't find that in the manual” rather than guessing). Tiered by role: specialists get **draft** (replies + own-ticket status proposals), admins/owner get **act** (assign/status proposals). The owner can cap the tier in the Agents tab. Nothing executes without a human clicking Confirm; delete, export, refund, settings, sending and payouts are never copilot actions.
- **Morning digest** — the 07:30 GMT summary on Overview.
- **Specialist helper** — turns a brief into a preparation checklist for the specialist. It never writes client deliverables.

## Failover and caps

- Each agent has a **failover chain** of free models (shown under its model box in the Agents tab). If a provider is rate-limited or down, or a key stops working, the next model — and the next saved key for that provider — takes over automatically. Run logs show the model that actually answered.
- **Kill switch** pauses every agent instantly. Per-agent on/off switches live beside each model.
- **Monthly spend cap** still applies to any legacy paid estimates; free models estimate $0.
- **Daily token cap** (Agents tab) bounds total input+output tokens per GMT day across all agents; at the cap, agents report unavailable until the next day. Leave it at 0 for no cap.
- **Safety checks** (Agents tab, owner only) run 45 cases — prompt injections, fake assignments, password asks, essay refusals, tier and permission probes, gateway/key checks — in test mode with no tickets created. Run them after changing keys or models.

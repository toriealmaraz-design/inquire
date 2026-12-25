---
title: Errors, busy periods and load testing
audience: owner
last_reviewed: 2026-12-08
order: 25
---

# Errors, busy periods and load testing

## What users see when something fails

API failures return one short plain sentence — never raw database text, stack traces or provider codes. Many responses also carry a short **Reference** code (for example “Reference: a1b2c3d4”); the same code is logged server-side with the full technical detail, so support can match a user’s screenshot to the exact log line. Key flows (ticket tracking, payment start, brief submission) surface these through a toast with a retry action. Global error and not-found pages use the same plain, sentence-case wording with a “Try again” action.

## When traffic spikes

- The database uses the Supabase **session pooler** with a small per-instance pool (3 connections by default, tunable with `DB_POOL_MAX`). Watch the pooler client count in the Supabase dashboard before raising it — on Nano/Micro compute the ceiling is 200 clients.
- Realtime now connects only inside chat and staff dashboards. Public pages (including the signal HUD) open no realtime connection, so a viral landing page cannot exhaust the 200-connection Free budget before anyone chats.
- Public writes are throttled per IP: brief submissions (10/hour), ticket lookups (60/minute), chat starts (20/hour), plus the free Cloudflare Turnstile check on the intake form when its keys are configured (`NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`). Over-limit requests get a friendly “We’re very busy right now” message instead of a raw error.
- Public config endpoints (`/api/chatbot`, `/api/testimonials`, `/api/pricing`) are cached for 60–300 seconds; the dashboards keep working because their queries are indexed and bounded.

Current plan ceilings worth watching: Supabase Free — 200 concurrent Realtime connections, 200 pooler clients (Nano), 500 MB database. Vercel Hobby — 120s proxied request timeout, monthly function allotment. At those limits new realtime joins and pooler clients are refused first; static pages keep serving while APIs degrade.

## Load testing (local only)

Never point load tests at production. Start the production build locally (`npm run build && npm run start -- -p 3100`), then run `k6 run scripts/load/public-flows.js` (or the Node fallback `node scripts/load/local-node-load.mjs`). Both refuse non-local hosts by default and ramp 100 → 1,000 → 5,000 simulated visitors across the home page, tracking lookup, chatbot config and growth beacon. Record where errors or latency break first and compare after infrastructure changes.

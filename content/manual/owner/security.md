---
title: Security habits
audience: owner
last_reviewed: 2026-12-06
order: 10
---

# Security habits

## Your account

- **MFA (two-factor):** if your Supabase account has a verified authenticator factor, the dashboard requires it at sign-in (AAL2). The owner account should always have one — check the **Setup checklist** in this help center.
- **Session timeout:** staff sessions expire after **30 minutes idle**. Shared devices: always sign out (header avatar menu / Sign out).
- **Rate limiting:** sign-in and sign-up throttle repeated attempts per IP/email automatically.

## Handling client data

- Client contacts are hidden behind codes by default. **Reveal contact** is logged with who/when/IP — only reveal when you need it.
- **Never share exports casually:** they are allow-listed (no passwords, tokens or payout numbers by construction), rate-limited and audit-logged, but they still contain business data. The staff-accounts export is owner-only.
- Payout numbers are shown masked (•••last 3) almost everywhere; changes are audit-logged and notified to the account owner.
- Database access is layered: app APIs enforce role capabilities server-side, and row-level security restricts direct database-API access (specialists only their own tickets; locked tables for audit/secrets/payout details).

## Golden rules

1. Never ask clients for passwords/PINs.
2. Never send exports or screenshots with contact details to personal email/WhatsApp.
3. If something looks wrong (odd export, unexpected access), check the **Audit log** tab first — it records who did what, when, and from which IP.

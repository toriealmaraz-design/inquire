---
title: Live Chat (only channel)
audience: owner
last_reviewed: 2026-12-07
order: 18
---

# Live Chat (only channel)

Clients talk to us in **Live Chat** — from the “Chat with us” button on every public page, from **Track** (ticket number + the phone/email from the brief), or by returning to the chat on the same browser. There is no phone or external-messaging contact anywhere on the site, in emails, in receipts, or in share templates.

## Privacy rules built into chat

- Staff appear as **Nexus specialist**, **Nexus support**, or **Owner** — never personal names beyond display names you already use internally, and never phone numbers or personal emails.
- Specialists and referral agents see clients by **anonymized code** only; real names appear for admins with the reveal-contact capability.
- **Off-platform contact guard:** a detector watches every chat message and internal note for phone numbers, emails, external contact links and handles.
  - Staff → client messages containing them are **blocked** with a clear reason.
  - Client → staff messages are **masked** (“[phone hidden]”) for everyone except admins with reveal-contact access; revealing is audit-logged.
  - Every detection is flagged under **Inboxes → Contact-detail flags** with per-person repeat counts. Mark flags reviewed there.
- Client chat is bound to their ticket when they arrive from Track or intake; the away message and queue position show when no staff member has replied recently.

## Messaging the Owner directly

The **owner.contact** capability controls direct staff-to-Owner threads (Owner inbox with unread counts, in the dashboard). It is granted to the Owner and Admin roles by default and can be edited in **Roles & permissions** (Pricing & alerts). Lane leads, specialists, referral agents and community admins do **not** have it by default: their “Ask for help” goes to the admin queue instead, and they cannot see Owner presence or profile details. Granting or revoking owner.contact is audit-logged and requires two-factor verification.

## Notifications

Staff are notified in-app and by Web Push (plus optional email in Settings). There is no external-messaging notification option.

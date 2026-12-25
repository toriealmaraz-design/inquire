---
title: Deliverables flow
audience: owner
last_reviewed: 2026-12-07
order: 17
---

# Deliverables flow

Finished work reaches the client through a review gate: **specialist submits → admin reviews → client downloads**. Files live in object storage (R2 when configured, otherwise a private Supabase bucket); the database keeps only a small record per file (name, size, checksum, status, delete-after date).

## Specialist

1. On the ticket, use the **Deliverables** panel: drag files in (or choose them), add an external link for very large packs, complete the **QA checklist** and sign it off, then **Submit for review**. Many files? Send one ZIP.
2. Limits (Settings → Workflow): max file size (25 MB default), max total per ticket (100 MB). Executables and scripts are blocked; the file content is verified, not just the name. Uploading the same file twice is refused by checksum.
3. If changes are requested, the admin's note shows at the top of the panel. Upload a revised version (round v2, v3…) and submit again. Older rounds are deleted after approval to save space.

## Reviewer (Admin / Owner / Lane lead)

- The **Review queue** (Tickets tab, and the **In review** board column) lists submissions oldest first with lane and deadline.
- Open the ticket to preview files (PDF, images, text where possible), read the handoff note, check the QA sign-off, then **Approve** or **Request changes** (note required). External links must be confirmed with **Confirm link opens** before approval — links can change after approval, so treat them per ticket.
- Nobody can approve their own submission, and lane leads only review their lane. The specialist is notified of every decision.
- After approval the ticket can be marked **Delivered** (the QA gate still applies); the client then downloads from Track.

## Client

On **Track**, after approval, the client sees the file list and downloads with the phone/email from their brief. Links expire in 15 minutes and are generated on demand. The existing client sign-off and revision requests (max 2) still apply; a revision request sends the ticket back to the specialist as **Changes Requested** with the client's note.

## Retention and storage health

Files are deleted automatically: after client sign-off (30 days default) or 60 days after approval if never signed off — both editable in Settings → Workflow. The weekly cleanup also removes abandoned drafts after 24 hours. Expired files keep their manifest record (name, size, checksum) so ticket history stays complete.

The Setup checklist shows a **Storage health** card: used vs plan limit (Supabase free 1 GB / R2 free 10 GB unless overridden), largest tickets, files due for deletion, warnings at 70% and 90%, and an owner-only **Delete expired now** action.

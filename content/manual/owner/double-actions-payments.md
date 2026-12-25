---
title: Double taps, retries and payments
audience: owner
last_reviewed: 2026-12-08
order: 22
---

# Double taps, retries and payments

Every important button in Gemini Nexus now disables on the first tap and shows a loading label. It re-enables only when the action finishes or fails, so a second tap cannot send the same request twice.

## How retries are protected

- **Briefs, payments, notes, refunds, payouts and manual payment records** carry a per-form **Idempotency-Key**. Retrying the same form replays the saved response for 24 hours instead of creating a second record — one brief per key, one note, one refund call, one payout marking.
- Database constraints are the final guard: one paid ledger row per payment reference, one live pending Paystack reference per ticket, and one issued receipt per payment.
- **Paystack links are reused** while pending and unexpired. Concurrent taps queue and share the same reference, so a client cannot be charged twice for the same quote. A reference is only replaced after it expires, is superseded by a changed quote, or definitively fails at Paystack.

## After paying

The Paystack webhook is the source of truth — the return page never marks a payment paid by itself. It polls the recorded status for up to two minutes while the payment is pending, then shows “We’re confirming your payment, check back on your tracking page”. The tracking page itself shows pending, paid or failed from the database.

When a verified payment is recorded and the brief contact is an email address, a receipt email is sent with the amount, ticket number and Paystack reference (this needs the SMTP settings in Settings → Email; without them the payment itself is unaffected).

## Daily reconciliation

Every morning, the existing daily sweep also compares Paystack’s most recent transactions with the local payment rows and ledger. Any mismatch — successful at Paystack but not recorded, amount differences, a paid row without a ledger entry — is written to the audit log (`payment.reconciliation_mismatch`) and surfaces in **Reports → Paystack payments**. Reconciliation is read-only: it flags, it never rewrites money records automatically.

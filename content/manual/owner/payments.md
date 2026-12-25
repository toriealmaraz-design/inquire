---
title: Payments (Paystack)
audience: owner
last_reviewed: 2026-12-08
order: 19
---

# Payments (Paystack)

Clients pay **after a quote is accepted**, through Paystack (card or Mobile Money). Specialist and agent payouts are unchanged manual MoMo batches — Paystack Transfers are not used.

## Keys (Settings → Payments)

- Paste your **secret key** (`sk_test_…` for testing, `sk_live_…` to go live), optional **public key**, and the **webhook signing secret** (`whsec_…`, Paystack dashboard → Developers → API configuration). Keys are encrypted at rest and owner-only (two-factor required to change); environment variables `PAYSTACK_SECRET_KEY`, `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY`, `PAYSTACK_WEBHOOK_SECRET` override the vault when set.
- **Test key** checks a key live without saving. Start on test keys; switch to live keys only when ready — the same UI fields take both.
- **Webhook URL** to register in Paystack: `https://<your-domain>/api/payments/paystack/webhook`. Test and live modes have separate webhook secrets — set the matching one for the mode in use.

## How a payment flows

1. Client opens **Track** (or asks Nexa in chat) → **Pay now** → enters the phone/email from their brief → Paystack checkout opens. The amount comes only from the stored quote: **100% by default**, or the **deposit %** in Settings (Workflow) for the first link; any later link charges the remaining balance.
2. Paystack posts the webhook; the server verifies the signature (current `Paystack-Signature` scheme and/or legacy `x-paystack-signature`), re-verifies the transaction with Paystack (reference, amount, GHS currency), and only then records it — in the ticket payment ledger and the Payments reconciliation view. Duplicate webhooks never double-record.
3. The ticket shows as paid only when payments cover the full quote. Receipts then download as before.
4. **Failed/abandoned** attempts are kept as records; use **Resend link** (Reports → Paystack payments) to issue a fresh link (previous pending links expire in 24 hours).

## Admin actions

In **Reports → Paystack payments**: reconciliation mismatches (amount differences, paid-at-Paystack-but-not-ledger), **Verify now** (re-checks a transaction), **Resend link**, and **Refund** (full or partial, through Paystack’s refund API; the ticket’s refund totals and revenue figures update). Card and Mobile Money details are never stored.

Refunds and payment figures update revenue totals automatically (refunded amounts are subtracted in reports).

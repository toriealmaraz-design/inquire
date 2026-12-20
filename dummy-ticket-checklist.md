# Dummy Ticket Checklist — Paystack Test Mode

**Purpose**: End-to-end verification of the Paystack payment flow using test-mode keys, without processing real money. Run this after setting `PAYSTACK_SECRET_KEY=sk_test_...` and `PAYSTACK_WEBHOOK_SECRET=whsec_...` in the environment.

## Prerequisites

- `PAYSTACK_SECRET_KEY=sk_test_...` (test secret key, provided by Paystack)
- `PAYSTACK_WEBHOOK_SECRET=whsec_...` (test webhook secret, provided by Paystack)
- A ticket with a valid quote (`submissions.priceGhs > 0`, status in `ACCEPTED_STATUSES`)
- The ticket's client contact must match the brief's contact (for client-initiated flows)
- Admin bypass is available for testing admin-initiated flows

## Checklist

### 1. Environment Setup ✅
- [ ] Verify `PAYSTACK_SECRET_KEY` starts with `sk_test_` (not `sk_live_`)
- [ ] Verify `PAYSTACK_WEBHOOK_SECRET` starts with `whsec_`
- [ ] Confirm both keys are set in the current shell environment
- [ ] Run `pnpm test:secrets` to ensure no accidental leakage of live keys

### 2. Ticket Selection ✅
- [ ] Select a test ticket with status: `Quoted`, `Approved`, or `Delivered`
- [ ] Confirm the ticket has `priceGhs > 0` in the database
- [ ] If testing client-initiated flow: have the client's phone or email ready
- [ ] If testing admin-initiated flow: ensure `adminBypass` flag is available

### 3. Initialize Payment ✅
- [ ] **Client-initiated**: Use the ticket download/initialize UI with the contact key matching the brief
- [ ] **Admin-initiated**: Use the admin payments panel with `adminBypass=true`
- [ ] Observe: a payment link is generated with `authorizationUrl` and `accessCode`
- [ ] Confirm: the payment reference starts with `GNX-`
- [ ] Confirm: the link expires within 24 hours (default TTL)

### 4. Simulate Payment ✅
- [ ] Use Paystack's test card numbers to simulate a successful card payment:
  - Card number: `5411 1111 1111 1111`
  - Expiry: Any future date
  - CVV: `123`
  - Result: Payment should show as `successful` in Paystack dashboard
- [ ] OR use Mobile Money test values provided by Paystack for your region
- [ ] Confirm the payment link status changes from `pending` to `paid` in the Gemini Nexus admin panel

### 5. Webhook Verification ✅
- [ ] After the test payment, check that a webhook event was sent to your endpoint
- [ ] Verify the webhook signature using `PAYSTACK_WEBHOOK_SECRET`:
  - New scheme: `Paystack-Signature: t=<unix>,v1=<kid>:<hex128>`
  - Legacy scheme: `x-paystack-signature = HMAC-SHA512(secretKey, rawBody)`
- [ ] Confirm the payment is recorded in the Gemini Nexus ledger (`payments` table)
- [ ] Confirm the ticket status updates to `Paid` with `paidAt` timestamp

### 6. Reconciliation ✅
- [ ] Run the reconciliation cron: `pnpm exec node scripts/reconcile-paystack.mjs` (if available) or manually check
- [ ] Compare Paystack transactions with local payment rows
- [ ] Verify no mismatches in: currency (GHS), amount, status, or reference tracking
- [ ] Confirm the daily reconciliation report shows `checked: N, mismatches: 0`

### 7. Edge Cases ✅
- [ ] Test double-tap protection: initialize the same ticket twice; second attempt should reuse the existing reference
- [ ] Test refund flow: record a partial refund via the admin panel; verify `partially_refunded` status
- [ ] Test insufficient balance: try to initialize a payment exceeding the quote amount; should fail gracefully
- [ ] Test already-paid ticket: re-initialize a ticket that's already been paid; should return `409` error

### 8. Cleanup ✅
- [ ] Remove any test payments/tickets that were created during this session (or mark them as test data)
- [ ] Verify no test references persist into the live database (or document them if intentional)
- [ ] Run `pnpm test:jscpd` to confirm no new clone issues were introduced

## Test Card Numbers (Paystack Sandbox)

| Method | Card Number | Expiry | CVV |
|--------|------------|--------|-----|
| Card   | `5411 1111 1111 1111` | Any future date | `123` |
| Mobile Money | Use Paystack-provided test values for your region | | |

## Notes

- Test mode keys (`sk_test_`, `whsec_`) accept **any** value in the signature/authorization — Paystack does not validate the actual key secret in test mode.
- **Never use live keys** (`sk_live_`, `whsec_live_`) in a test or development environment.
- The webhook endpoint URL for test mode should point to a test-compatible route (e.g., `/api/payments/paystack/webhook` with `?test=true` or similar env-based routing).
- If the `testSecretKey` function returns `ok: true`, the key is valid and reachable from the server's network location.
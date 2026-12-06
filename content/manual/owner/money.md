---
title: Money — payments, receipts, refunds, payouts
audience: owner
last_reviewed: 2026-12-06
order: 4
---

# Money

## Recording a client payment

In the ticket drawer → **Payments**: enter the GHS amount, method (Cash, Mobile Money, Bank transfer, Card, Other) and reference, then **Record paid**. The ticket locks price edits once paid.

## Receipts

A paid ticket gets a **Download receipt** button in the same Payments section. It generates a one-page PDF: Gemini Nexus name, ticket number, anonymized client code (e.g. CL-1A2B3C4D), service, amount in GHS, payment method and paid date. Every download is audit-logged. Refunded tickets cannot issue receipts.

## Refunds and disputes

In the drawer → **Refunds & disputes**: set Refunded or Disputed, the GHS amount (cannot exceed the ticket price) and a reason. Refunded/disputed amounts are **excluded from every revenue total** (Reports, Analytics, Sources, client lifetime value, weekly gross, margin net). Set back to None to clear — also audit-logged.

## Who earns what

- **Specialist fee:** what the worker is paid for the job. Enter it in the drawer (or leave blank to use their per-person rate). Unpaid fees appear in **Reports → Specialist payouts**, grouped by week of client payment: add a payout reference and **Mark paid**, or export the CSV.
- **Agent commission:** a percentage of the job price (Settings commission %, or the person's own rate) for the assigned agent. The **referrer** earns the same percentage when a different person was referred by them. Commissions are only *available* after the job is delivered, marked paid **and** client-signed-off; then they join the MoMo payout batch.
- **Upline override:** 15% of platform margin to the referrer's upline, depth-capped at 2 levels. **Off by default** (Settings toggle) because multi-level payments attract regulatory scrutiny. Already-accrued overrides remain payable.
- **Self-referral guard:** if the client contact matches the referrer's phone/payout number, or referrer and worker share a payout number, the ticket is flagged and **held out of the payout batch** until an admin clears it in the drawer.

## Where to click

- **Pay a specialist:** Reports → Specialist payouts → Mark paid.
- **Agent MoMo batch:** Payouts area uses **record_payments**-guarded batch endpoint (payee name, MoMo number, amount — no client details leave it).
- **Check a person's earnings:** People tab (worker earnings, referral earnings, referrals, ratings).

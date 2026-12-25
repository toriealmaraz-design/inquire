---
title: Roles, permissions & promotions
audience: owner
last_reviewed: 2026-12-07
order: 15
---

# Roles, permissions & promotions

Roles and permissions are data, edited by the owner in **Pricing & alerts → Roles & permissions**. Assignments also drive access only when the Workflow setting **Data-driven role engine** is on; with it off, the built-in Owner/Admin/Specialist checks apply exactly as before.

## Editing roles

- The matrix lists every capability (grouped) against every role. The dropdown in each cell sets the scope: **own** (only their own records), **assigned** (tickets assigned to them), **lane** (one service lane), **team**, **all**, or **deny**, and blank removes the grant.
- **Owner** always keeps every critical capability (permanent deletion, user export, retention, global commission, role editing, AI keys, kill switch). Critical capabilities cannot be granted to any other role.
- **Community roles** (Referrer, Community Admin) can never receive contact reveal, client-data deletion, exports, or money-movement capabilities — referrers never see client contact details or brief text.
- New roles start with no grants. Rank decides who can assign whom: you can only assign roles below your own rank. The last active owner can never be demoted or deactivated, and nobody can remove their own assignment.
- Critical changes (critical grants, granting Owner, deactivating a role, rollbacks) require two-factor verification with a factor enrolled.
- **Temporary grants** give one person a capability for 1–90 days with a required reason. High/critical capabilities are refused for temporary grants, and you cannot grant yourself. Revoke any time from the list.
- **Policy versions**: every change records a full snapshot. **Roll back** restores roles and grants from any version (assignments are untouched) and records the rollback as a new version.

## Earned promotions (People → Promotion queue)

1. **Monthly snapshot (GMT).** A daily job ranks referrers by paid referrals, then earnings, then referrals. Snapshots sit in a **3-day dispute window** first; figures can be challenged before anyone is marked eligible.
2. **Quality gates.** Top referrers must clear the thresholds in Promotion rules (Promotion queue → rules): minimum paid referrals and earnings in the month, minimum average rating (waived with fewer than 3 ratings), and no integrity flags on referred tickets in 90 days. Owners can also **Nominate for review** from People or the leaderboard at any time.
3. **Approval.** An owner or admin senior to the target role approves (never their own case). Approval starts **30-day probation** as Community Admin — an earned, scoped assignment; the same ceiling rules as temporary grants apply, so probation can never carry high-risk powers.
4. **Confirm or revert.** At probation end the daily job checks complaints and integrity flags during probation against the rules: pass confirms the role, fail reverts it automatically. An approver can also confirm or revert early from the queue.
5. **Demotion.** If a confirmed Community Admin falls below the monthly paid-referrals floor, a demotion-review case opens; an owner/admin can demote from the queue, which ends the earned assignment.

Promotion thresholds (dispute days, probation length, minima, probation tolerance, demotion floor, eligible limit) are listed under **Promotion queue → Promotion rules** and are owner-editable data.

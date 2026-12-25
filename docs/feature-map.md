# Gemini Nexus Feature Map

## Duplicate Features (more than one owner marked with 🔴)

### 1. Morning Digest / Alert Routes
- **admin/morning-digest** (GET) - loads digest data via `latestDigest`, requires `manage_tickets`
- **admin/agents/digest** (POST) - runs digest manually via `runMorningDigest`, requires `manage_settings`, rate limited, with audit logging
- **cron/morning-digest** (GET) - daily cron job (07:30 GMT), requires CRON_SECRET, same `runMorningDigest()` pipeline
- Owners: Admin dashboard (view), Agents (manual run), Cron (daily sweep)
- 🔴 Duplicate - same underlying pipeline, different entry points and auth

### 2. Alert Routes
- **admin/alerts** (GET) - dashboard shows deadline warnings, requires `view_assigned_tickets`, uses pool query
- **cron/deadline-alerts** (GET) - daily email sweep for overdue tickets, requires CRON_SECRET, sends emails, payment reconciliation, audit dedup
- Owners: Admin panel (UI), Cron job (email)
- 🔴 Duplicate - similar deadline logic, different UI/output (email vs JSON)

### 3. Inbox/Thread Routes
- **admin/owner-inbox** - Owner/admin inbox view, requires `manage_tickets` + owner principal, shows owner threads with unread counts
- **owner-thread** - Staff-to-Owner messaging, requires `owner.contact` capability, staff can create/view threads
- Owners: Owner/admin panel, Staff messaging
- 🔴 Duplicate - related owner-thread functionality, different audiences and capability gating

### 4. Chat/Conversations Routes
- **admin/inboxes** - Client conversation counts (chat + feedback + complaints), requires `view_clients`, uses pool queries
- **admin/chat/conversations** - Staff conversation list with anonymized client names, requires `update_assigned_ticket`, reveals names based on `reveal_contacts` capability
- Owners: Admin panel (counts), Staff panel (detailed list)
- 🔴 Duplicate - related conversation data, different views and access levels

## Single-Owner Features (no duplicate marker) ✅

### Error Handling
- `lib/api-error.ts` and `lib/api-errors.ts` - dual implementations (merge in progress)
- `lib/money.ts` - one `roundGhs` implementation + `formatGhs`, `formatGhsShort`, used by Paystack, commissions, quotes, receipts, reports and exports ✅
- `lib/phone.ts` - one module exporting `detectPhone`, `maskPhone`, `containsContact`, `contactKey` ✅
- `lib/csv-safe.ts` - one CSV helper (`neutraliseCsvCell`) ✅
- `lib/notification-config.ts` - renamed from `lib/notifications.ts` ✅

## Routes needing investigation
- admin/morning-digest vs admin/agents/digest vs cron/morning-digest
- admin/alerts vs cron/deadline-alerts
- admin/owner-inbox vs owner-thread
- admin/inboxes vs admin/chat/conversations

## Modules and their routes/components

### lib/notify.ts / lib/notifications.ts
- `notifyUsers()` - send in-app notifications
- `notifyIfPref()` - check preferences before notifying
- Used by: chat-guard, submissions, assignments, reviews, payments, applications, deadline alerts, digests, complaints, announcements, flags

### lib/push.ts
- `sendPush()` - push notifications to devices
- Also saves in-app notifications (duplicate with notifyUsers)

### lib/phone.ts
- `contactKey()` - normalize Ghana phone formats
- `detectPhone()` - detect Ghanaian phone patterns
- `maskPhone()` - mask phone for display
- `containsContact()` - check if key contains high-risk contact

### lib/csv-safe.ts
- `neutraliseCsvCell()` - CSV formula injection guard
- `escapeHtml()` - HTML escape for safe rendering

### lib/money.ts
- `roundGhs()` - round to 2 decimal places
- `formatGhs()` - format as "GHS x.xx"
- `formatGhsShort()` - format as "x.xx"

### Components
- components/dashboard/shell.tsx - DashboardNavItem
- components/referral-leaderboard.tsx - ReferralLeaderboardEntry

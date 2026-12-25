# Gemini Nexus Contributing Guide

## Development Workflow

### Prerequisites
- `pnpm install` to install dependencies
- Run `pnpm typecheck` before committing to ensure TypeScript validation passes
- Run `pnpm build` to verify the full build passes

### Code Quality Checks (pre-commit)
All commits must pass the following checks. They are enforced via the `pre-commit` hook:

1. **`pnpm run test:knip`** - Identifies unused files, exports, and dependencies
2. **`pnpm run test:jscpd`** - Detects code clones/duplicates
3. **`pnpm run test:madge`** - Checks for circular imports

If any check fails, fix the issue before committing.

### Module Consolidation Rules

When adding new modules or functions, follow these guidelines to prevent duplication:

1. **Error handling**: All error-related code should live in `lib/api-errors.ts`. Do not create new error modules - extend the existing one.

2. **Money formatting**: All GHS rounding and formatting must use `lib/money.ts`:
   - `roundGhs()` - round to 2 decimal places
   - `formatGhs()` - format as "GHS x.xx"
   - `formatGhsShort()` - format as "x.xx"

3. **Phone/contact detection**: All phone normalization should use `lib/phone.ts`:
   - `detectPhone()` - detect Ghanaian phone patterns
   - `maskPhone()` - mask phone for display
   - `containsContact()` - check if key contains high-risk contact
   - `contactKey()` - normalize to internal key

4. **CSV helpers**: All CSV cell neutralisation should use `lib/csv-safe.ts`:
   - `neutraliseCsvCell()` - guard against formula injection
   - `escapeHtml()` - HTML escape for safe rendering

5. **Notification config**: The single source of truth is `lib/notification-config.ts` (renamed from `lib/notifications.ts`). Do not create new notification config modules.

### Duplicate Route Investigation

When adding new routes or endpoints, check the following for potential duplicates:

| Route Group | Possible Duplicates | Action |
|-------------|---------------------|--------|
| Morning digest | `admin/morning-digest`, `admin/agents/digest`, `cron/morning-digest` | Evaluate if they can share the same pipeline |
| Alerts | `admin/alerts`, `cron/deadline-alerts` | UI vs cron - coordinate but may remain separate |
| Owner inbox | `admin/owner-inbox`, `owner-thread` | Different audiences (Owner vs Staff) - keep separate but coordinate |
| Conversations | `admin/inboxes`, `admin/chat/conversations` | Counts vs detailed list - keep separate |

### Git Conventions
- Run `npm run typecheck` before creating a PR
- Ensure all new exports are documented
- Update `docs/feature-map.md` when adding/removing modules or changing ownership
- Never commit duplicate implementations - merge with existing modules first

### Stage Checklist
Each PR must satisfy all stage checks:

- **Stage A**: TypeScript typecheck passes
- **Stage B**: No new code clones above 100 tokens (jscpd)
- **Stage C**: No unused exports/dependencies (knip)
- **Stage D**: No circular imports (madge)
- **Stage E**: SQL grant count correct (157→161 already fixed)
- **Stage F**: Build passes with all stage checks
- **Stage G**: Notification config in `lib/notification-config.ts`
- **Stage H**: Money maths in `lib/money.ts`
- **Stage I**: Contact detection in `lib/phone.ts`
- **Stage J**: CSV safety in `lib/csv-safe.ts`

### Adding New Functionality

1. First, check if a similar module already exists - if so, extend it rather than creating a new one
2. If no existing module covers the functionality, create a new file in `lib/` following the patterns established
3. Update `docs/feature-map.md` to reflect the new module
4. Run all quality checks (`pnpm test:knip`, `pnpm test:jscpd`, `pnpm test:madge`)
5. Add tests for new functionality in the appropriate `scripts/check-*.mjs` file
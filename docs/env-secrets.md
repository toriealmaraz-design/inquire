# Environment variables and secret rotation

Secrets live **only** in environment variables. The app no longer reads AI
keys, Paystack keys, the Telegram bot token or the VAPID private key from the
database, and no admin screen accepts key material.

`.env.example` (tracked) lists every name. `.env`, `.env.local` and
`.env.*.local` are git-ignored and must never be committed.

## Required at boot

| Name | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public Supabase project URL (browser-safe). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anon key (browser-safe; RLS protects data). |
| `DATABASE_URL` | Server-only Postgres URL (Supabase session pooler). |
| `SUPER_ADMIN_EMAIL` | Owner email auto-approved on first sign-in. |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin for links and redirects. |

On boot the server logs **names only** for any missing required variable:
`Environment check: missing required variables (names only): …`.

## Optional integrations

`SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `SESSION_POLICY_SECRET`,
`PAYSTACK_SECRET_KEY`,
`PAYSTACK_WEBHOOK_SECRET`, `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY`, `SMTP_*`,
`EMAIL_FROM`, `EMAIL_REPLY_TO`, `R2_*`, `TELEGRAM_BOT_TOKEN`,
`TELEGRAM_CHAT_ID`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
`TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.

## AI key pools

Each provider reads a comma-separated list, tried left to right:

```
GROQ_API_KEYS=key1,key2
GEMINI_API_KEYS=key1,key2
MISTRAL_API_KEYS=key1
OPENROUTER_API_KEYS=key1
NVIDIA_API_KEYS=key1
CEREBRAS_API_KEYS=key1      # status only; not routed (no permanent free tier)
```

- Free-tier keys only; paid model ids are refused.
- Rate-limited keys cool down using `retry-after`; invalid keys are skipped.
- Usage/health is stored in `ai_key_slots` as a SHA-256 fingerprint plus a
  position. No key, prefix or last-4 is stored or returned.
- The owner **Agents → API key & controls** panel shows provider, slot count,
  labels (`Groq #1`), status, usage counts, and lets the owner pause/resume a
  slot by position. **Check status** performs a live provider check.

## Vercel setup

1. Vercel → Project → Settings → Environment Variables.
2. Add every name **per environment** (Production, Preview, Development).
   Preview must not reuse production secrets.
3. Mark every server-only value (all except `NEXT_PUBLIC_*`) as **Sensitive**.
4. Changing a value requires a **redeploy**; running functions keep the old
   value until then.

## Zero-downtime rotation

1. Create the new credential at the provider.
2. Append it to the comma-separated list, keeping the old one:
   `PROVIDER_API_KEYS=old,new` (Paystack webhook: `whsec_old,whsec_new`).
3. Redeploy and confirm traffic succeeds.
4. Remove the old value and redeploy again.
5. Revoke the old credential at the provider.

For `PAYSTACK_SECRET_KEY`, rotate in the Paystack dashboard and update the
single value; for `VAPID_*`, generate a pair once and keep it stable —
changing it invalidates every push subscription.

## Keys to rotate after the vault removal

The encrypted vault (`agent_secrets`) previously held AI provider keys and
Paystack keys; `settings` held the VAPID private key and Telegram bot token.
Even though no live secret was found in git history or the build, treat every
credential that was ever stored there as exposed to the database role:

- [ ] Every AI provider key that was in the vault (Groq, Gemini, Mistral,
      OpenRouter, NVIDIA; Cerebras if any).
- [ ] Paystack secret key, public key and webhook signing secret.
- [ ] VAPID public/private pair (regenerate; subscriptions must re-subscribe).
- [ ] Telegram bot token (revoke via @BotFather if one existed).
- [ ] `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` password, SMTP password,
      R2 access keys and `CRON_SECRET` if they were ever pasted into the
      database or an admin form.

Issuing new credentials and appending them to the env lists (above) rotates
without downtime.

## Scanning

- CI: `.github/workflows/secret-scan.yml` runs gitleaks on every push and pull
  request with full history (`fetch-depth: 0`).
- Local: `npm run test:secrets` checks ignore rules, `NEXT_PUBLIC_*` hygiene,
  removed vault references and obvious live-key patterns.
- `.gitleaks.toml` only allowlists the fake fixtures in the payment test
  (`sk_test_abc`, `whsec_test_1`).

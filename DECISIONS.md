# Decisions

One line per non-obvious choice, newest last.

- 2026-08-25 · Machine had no Node.js or Homebrew; installed official Node v22.19.0 (LTS) into `~/.local/node`, PATH added in `~/.zshrc`. Removable by deleting that dir + line.
- 2026-08-25 · Cloudflare API token stored at `~/.config/telegram-planner/cf_token` (chmod 600, outside the repo); wrangler reads it via `CLOUDFLARE_API_TOKEN`.
- 2026-08-25 · `@cloudflare/workers-types` v5 (spec predates the major bump; wrangler 4.126 requires it). `@types/telegram-web-app` ^9.6.0 for the same reason.
- 2026-08-25 · Worker named `planner`; account workers.dev subdomain is `telegram-planner`, so the live URL is https://planner.telegram-planner.workers.dev.
- 2026-08-25 · Cron trigger deferred to M5 rather than shipping a no-op `scheduled()` handler in M0 — the spec's config snippet includes it, but an empty cron just burns invocations.
- 2026-08-25 · Rate limiter is an in-isolate fixed-window counter (120/min/user). Not globally exact across isolates, but the spec asks for cheap insurance, not quotas.
- 2026-08-25 · Task-list pagination: cursor keyset on ULID, but the default sort is due-date/priority/position, so pages aren't globally re-sorted. At default limit 50 a personal planner never pages; revisit only if it ever does.
- 2026-08-25 · Auth middleware also upserts the user (not just the bot's /start) — the Mini App can be opened via the menu button by someone who never sent /start.
- 2026-08-25 · User upsert is a single INSERT ... ON CONFLICT DO UPDATE — concurrent first requests raced the unique telegram_id index into 500s in testing.
- 2026-08-25 · vitest-pool-workers 0.22 (vitest v4) replaced `defineWorkersConfig` with a `cloudflareTest` Vite plugin; config written against the new API.
- 2026-08-25 · Telegram accepted the `workers.dev` webhook URL (§2.1 risk retired) — no custom domain needed.
- 2026-08-25 · Bots: prod `@lilplanner_bot`, dev `@lilplanner_dev_bot`. Tokens + webhook secrets live only in `wrangler secret` and `~/.config/telegram-planner/` (chmod 600).
- 2026-08-25 · Bot rebuilds the grammY object per request but caches `botInfo` per isolate — one getMe per cold start, no shared mutable deps across concurrent updates.
- 2026-08-25 · Mini App URL in bot keyboards derives from the webhook request's own origin — no APP_URL config to drift between environments.
- 2026-08-25 · Unknown slash commands get a "try /help" reply rather than being captured to the inbox (a typo'd command is not a note).
- 2026-08-25 · vitest-pool-workers 0.22 dropped `fetchMock`; bot tests stub `globalThis.fetch` for api.telegram.org instead (same isolate, so it works).

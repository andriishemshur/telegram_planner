# Decisions

One line per non-obvious choice, newest last.

- 2026-08-25 · Machine had no Node.js or Homebrew; installed official Node v22.19.0 (LTS) into `~/.local/node`, PATH added in `~/.zshrc`. Removable by deleting that dir + line.
- 2026-08-25 · Cloudflare API token stored at `~/.config/telegram-planner/cf_token` (chmod 600, outside the repo); wrangler reads it via `CLOUDFLARE_API_TOKEN`.
- 2026-08-25 · `@cloudflare/workers-types` v5 (spec predates the major bump; wrangler 4.126 requires it). `@types/telegram-web-app` ^9.6.0 for the same reason.
- 2026-08-25 · Worker named `planner`; account workers.dev subdomain is `telegram-planner`, so the live URL is https://planner.telegram-planner.workers.dev.
- 2026-08-25 · Cron trigger deferred to M5 rather than shipping a no-op `scheduled()` handler in M0 — the spec's config snippet includes it, but an empty cron just burns invocations.

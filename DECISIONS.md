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
- 2026-08-26 · Bug: `useMainButton` had `onClick` in its effect dependency array, but every caller passes a fresh closure each render (to close over current form state) — so the button was hidden and re-shown on every keystroke, reported by the client as "Save disappears while I'm typing." Fixed by holding the handler in a ref; the show/hide effect now only depends on genuinely visual props (text/enabled/progress/visible). Reproduced quantitatively via an instrumented MainButton stub in `web/dev.html` (`window.__mainButtonCalls`): old code produced 14 show + 14 hide calls for 14 keystrokes, fixed code produces 1 show + 0 hide. No frontend test harness exists yet (web workspace has no vitest/jsdom) — verifying MainButton-driven UI needs the dev.html instrumentation until one is built.
- 2026-08-25 · `web/dev.html` is a browser harness stubbing `window.Telegram` with initData signed by the `.dev.vars` token — full app against `wrangler dev` without a phone. Not in the production build (vite only bundles index.html; verified 404 on prod).
- 2026-08-25 · Inbox type change in the Mini App cycles note→idea→task on tap (one-tap chip beats a 3-option menu at phone sizes); the bot keeps the explicit 3-button row.
- 2026-08-25 · Sheets use Telegram MainButton when available with an in-sheet fallback button otherwise, so the dev harness and any WebView quirk still get a submit path.
- 2026-08-26 · Home sections are declared in `web/src/features/home/sections.ts` rather than hardcoded in HomeTab, so Phase 2 (per-user toggle + reorder) becomes a stored array of ids instead of a rewrite.
- 2026-08-26 · Streak lives in the header, not as a section: it's a status rather than a list, and at the bottom of a long scroll nobody would see it. A streak survives a day that hasn't finished yet (anchors on yesterday if nothing is done today), otherwise it would read 0 every morning and punish the user for waking up.
- 2026-08-26 · Quick-win toggle moved directly under the title in TaskSheet and shrunk to a chip. Cause of its 0% adoption: the title autofocuses, the keyboard covers everything below it, and the toggle sat under Priority — unreachable without scrolling, so nobody knew it existed.
- 2026-08-26 · Persisted-cache buster switched from `pkg.version` to `${version}-${Date.now()}` at build time. A hand-bumped version had already gone stale: adding fields to `/api/home` let an old cached shape rehydrate into new code and white-screen the app for every existing user. Costs one skeleton load per deploy; that trade is not close. `normalizeHome()` in the hook is the belt-and-braces second line of defence.

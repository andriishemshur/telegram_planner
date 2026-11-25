# Telegram Planner

[![CI](https://github.com/andriishemshur/telegram_planner/actions/workflows/ci.yml/badge.svg)](https://github.com/andriishemshur/telegram_planner/actions/workflows/ci.yml)

A personal task planner that lives inside Telegram. You message the bot to capture a
thought in seconds; a Telegram Mini App turns those inbox items into tasks and projects,
shows a "what do I do now" home screen, and the bot sends one short daily summary.
It runs as a single Cloudflare Worker and speaks English, Russian and Ukrainian.

Built with AI-assisted development (Claude Code): I defined the scope, milestones and
design decisions (see [DECISIONS.md](DECISIONS.md)) and reviewed and tested each change.

## Architecture

```mermaid
flowchart LR
    U([User in Telegram])
    TG[Telegram Bot API]
    subgraph W[Cloudflare Worker - one origin]
        WH["/telegram/webhook<br/>grammY bot"]
        API["/api/*<br/>Hono REST + auth middleware"]
        CRON["scheduled()<br/>daily digest, weekly backup"]
        STATIC[Mini App static assets]
    end
    D1[(Cloudflare D1<br/>SQLite via Drizzle)]
    MA[Mini App<br/>React + TanStack Query]

    U -- messages --> TG -- webhook --> WH
    U -- opens --> MA
    STATIC -. serves .-> MA
    MA -- "fetch + initData" --> API
    WH --> D1
    API --> D1
    CRON --> D1
    CRON -- digest --> TG
```

- **Bot** ([src/bot/](src/bot/)): captures text into the inbox, inline buttons to retype
  or delete, `/today`, `/inbox`, `/settings`.
- **API** ([src/api/](src/api/)): REST for inbox, tasks, projects, home dashboard and user
  settings; every request is authenticated and scoped to one user.
- **Mini App** ([web/src/](web/src/)): Home, Inbox, Tasks, Projects, Settings; optimistic
  updates and an offline-tolerant persisted cache.
- **Cron** ([src/cron/](src/cron/)): every 15 min sends each user at most one digest per
  local day; a weekly backup job (see limitations).
- Full specification: [telegram-planner-spec.md](telegram-planner-spec.md).

## Stack

| Layer | Tech |
|---|---|
| Language | TypeScript 5.9 (strict), npm workspaces |
| Runtime | Cloudflare Workers (single deployment serves API, webhook and static app) |
| HTTP / bot | Hono 4, grammY 1.45 |
| Database | Cloudflare D1 (SQLite), Drizzle ORM 0.45, 4 migrations |
| Validation | Zod 4, schemas shared between server and client ([shared/](shared/)) |
| Frontend | React 19, React Router 7, TanStack Query 5, Tailwind CSS 4, Vite 7 |
| Tests / CI | Vitest 4 with `@cloudflare/vitest-pool-workers`, GitHub Actions |

## Security & data isolation

- **Telegram initData HMAC:** every API call carries Telegram's signed `initData`; the
  server recomputes the HMAC-SHA256 with the bot token, compares in constant time and
  rejects data older than 24 h. [src/auth/initData.ts](src/auth/initData.ts)
- **Webhook secret:** the webhook only accepts requests carrying the secret token set at
  registration; replayed updates are dropped via a `processed_updates` table.
  [src/index.ts](src/index.ts)
- **Per-user scoping:** all reads and writes go through a data layer bound to the
  authenticated user id, so another user's rows are unreachable; covered by a dedicated
  test. [src/db/scoped.ts](src/db/scoped.ts), [test/tenancy.test.ts](test/tenancy.test.ts)
- **AES-256-GCM at rest:** task, inbox and project text is encrypted before it reaches
  the database (random 12-byte IV per value, versioned `v1:` format, key held as a
  Worker secret). [src/lib/crypto.ts](src/lib/crypto.ts)
- **Rate limit:** 120 requests per minute per user on the API.
  [src/lib/ratelimit.ts](src/lib/ratelimit.ts), applied in
  [src/auth/middleware.ts](src/auth/middleware.ts)

## Testing

118 tests in 14 files ([test/](test/)), run inside the Workers runtime against a real
local D1 database with migrations applied (no mocked database).

| Group | Files | Tests | What it covers |
|---|---|---|---|
| Security | `auth`, `tenancy`, `crypto` | 18 | tampered / wrong-key / stale / malformed initData; cross-user access on every endpoint; encryption round-trip, random IV, tamper detection |
| Bot | `bot` | 18 | webhook secret and update dedup, text capture, truncation, commands, inline callbacks |
| API & domain | `tasks`, `inbox`, `home`, `layout`, `users` | 49 | CRUD, PATCH semantics, filters, inbox conversion, dashboard sections, write-only-when-needed user resolution |
| Scheduled jobs | `reminders`, `backup` | 10 | one digest per day, timezone handling, backup export / retention / failure path |
| Utilities & i18n | `dates`, `streak`, `i18n` | 23 | date math, streak rules, locale resolution, plurals, bot replies per language |

```bash
npm ci
npm test                             # all tests
npm run typecheck                    # server + scripts
npm run typecheck --workspace web    # Mini App
```

The same steps run in CI on every push and pull request to `main`. Tests need no real
secrets: fixed test values live in [vitest.config.ts](vitest.config.ts).

## Known limitations

- The rate limiter counts per Worker isolate in memory, so it is not a global limit.
- Weekly backups are implemented and tested but **not enabled** in production: R2 is not
  activated on the account, so the binding is commented out in
  [wrangler.jsonc](wrangler.jsonc).
- No error alerting: unhandled errors only reach Worker logs.
- Lists fetch up to 200 items with no "load more" in the UI.
- The digest cron scans all users every 15 minutes; fine at current scale, needs an index
  before growth.
- The Mini App UI has no automated tests; it is checked by type checking and manually.
- Content is encrypted at rest, not end-to-end: the server holds the key so it can run
  search, the dashboard and the digest. The trade-off is documented in
  [DECISIONS.md](DECISIONS.md).

The full backlog is in [ROADMAP.md](ROADMAP.md).

## More docs

- [DECISIONS.md](DECISIONS.md): dated log of design decisions and trade-offs
- [telegram-planner-spec.md](telegram-planner-spec.md): original specification
- [DESIGN.md](DESIGN.md) · [FEATURES.md](FEATURES.md) · [ROADMAP.md](ROADMAP.md)
- [docs/RUNBOOK.md](docs/RUNBOOK.md): deploying, troubleshooting, backups, key handling

# Telegram Planner (MVP) — Implementation Spec

**Client:** Andrii (`@andriishemshur`) · **Implementer:** Fable 5 · **Version:** 2.0 · **Date:** 2026-08-25

---

## 0. How to read this document

This is a specification, not a brainstorm. Sections marked **LOCKED** are decisions already
made — implement them as written. If implementation reveals a locked decision is wrong,
say so explicitly with the reason and the proposed alternative; do not silently substitute.

Sections marked **YOUR CALL** are genuinely open.

Everything the client needs to supply is collected in §12. Ask for all of it in one
message at the point it is first needed — not one credential at a time.

---

## 1. Product in one paragraph

A personal planner that lives entirely inside Telegram: a bot for fast capture, and a Mini
App for organising. Three entities: **Inbox**, **Tasks**, **Projects**. The user fires a
thought at the bot in two seconds; later they open the Mini App and turn inbox items into
tasks or projects. No Notion, no AI, no web dashboard outside Telegram.

The only user today is the client. The system must nonetheless be **multi-user-correct from
row one** — every record owned by a user, every query scoped to the authenticated user,
zero hardcoded identities. Multi-user *product* features (billing, admin, onboarding,
marketing) are out of scope; multi-user *architecture* is not.

**Success = the client uses this daily on his phone instead of what he uses now.** Optimise
every decision against that, not against theoretical scale.

---

## 2. Stack — LOCKED

The original brief suggested Node + Express + Telegraf + Prisma + SQLite on Fly/Railway. The
constraint "free tier only" changes the right answer. Here is what to build and why.

| Layer | Decision | Why |
|---|---|---|
| Runtime | **Cloudflare Workers** | The only genuinely permanent free tier that doesn't cold-start. Render's free tier sleeps after 15 min idle and takes ~60s to wake — for a bot poked a few times a day, *every* interaction would be a cold start, and Telegram would retry or drop webhooks in the meantime. Workers start in single-digit ms. |
| HTTP framework | **Hono** | Workers-native, Express-shaped API, first-class TypeScript, tiny. Express does not run on Workers. |
| Bot library | **grammY** | Has official, maintained Cloudflare Workers support (`webhookCallback(bot, 'cloudflare-mod')`). Telegraf assumes Node APIs and is painful on Workers. grammY's ergonomics are equivalent or better. |
| Database | **Cloudflare D1** | It *is* SQLite — the client's original preference — but managed, backed up, and free permanently (5 GB, 5M reads/day, 100k writes/day; this app will use a rounding error of that). No volumes, no Litestream, no single-machine pinning. |
| ORM | **Drizzle ORM** | First-class D1 support and a clean migration flow (`drizzle-kit generate` → `wrangler d1 migrations apply`). Prisma on D1 works but needs driver-adapter previews and a `migrate diff` dance, and its engine bloats the Worker bundle. Drizzle is also plain SQL-shaped, which makes the "add Areas later" story trivial. |
| Mini App | **Vite + React + TypeScript** | As briefed. |
| Telegram Web App SDK | **Official `telegram-web-app.js` script + `@types/telegram-web-app`** | `@telegram-apps/sdk-react` is good but its API has churned across majors. The official global (`window.Telegram.WebApp`) is stable, universally documented, and has zero version-drift risk. |
| Server state | **TanStack Query** | Caching, optimistic updates, retries. No Redux/Zustand — there is no client state worth a store. |
| Styling | **Tailwind CSS v4** | Telegram injects theme variables as CSS custom properties; Tailwind v4's CSS-first config maps onto them directly (§8.3). |
| Validation | **Zod**, schemas shared between Worker and Mini App | One definition of a valid Task, used for request validation and form validation. |
| Testing | **Vitest + `@cloudflare/vitest-pool-workers`** | Runs tests inside the real Workers runtime against a real local D1. Catches Workers-specific breakage that mocked tests miss. |
| Hosting cost | **$0/month** | Workers free plan: 100k requests/day, cron triggers included. D1 free plan as above. `*.workers.dev` gives a valid HTTPS domain at no cost. |

### 2.1 The one thing to verify early

Telegram must accept the `*.workers.dev` subdomain for both the webhook and the Mini App
URL. It should — it is a valid HTTPS endpoint with a trusted certificate on port 443 — but
**verify this in Milestone 0, before building anything on top of it.** If Telegram rejects
it, the fallback is a custom domain on Cloudflare (the client would need to own or register
one; flag it immediately rather than working around it).

### 2.2 One deployment, one origin

The Worker serves both the API and the built Mini App static assets, from the same origin:

```jsonc
// wrangler.jsonc
"assets": { "directory": "./web/dist", "binding": "ASSETS",
            "run_worker_first": ["/api/*", "/telegram/*", "/health"] },
"triggers": { "crons": ["*/15 * * * *"] }
```

This eliminates CORS entirely, halves the deployment surface, and means the Mini App and API
can never be version-skewed. Do not split them.

---

## 3. Data model — LOCKED

SQLite/D1 via Drizzle. Conventions that apply to **every** table:

- **IDs are ULIDs** (26 chars, lexicographically sortable, URL-safe). Not autoincrement
  integers: sequential IDs leak record counts and invite enumeration once there is more than
  one user. Sortability gives cursor pagination for free, and 26 chars fits comfortably in
  Telegram's 64-byte `callback_data` budget.
- **Every table has `created_at` and `updated_at`** (stored as integer Unix ms, UTC).
- **Every user-owned table has `user_id NOT NULL` with an index whose first column is
  `user_id`.** No exceptions.
- **Deletes are soft** (`deleted_at` nullable). The client's roadmap includes an Archive;
  hard deletes would make it unimplementable retroactively. Every read filters
  `deleted_at IS NULL`.
- **Enums are `TEXT` with a `CHECK` constraint**, plus a Zod enum in shared code. SQLite has
  no native enum type, and Drizzle/D1 will not fake one. The CHECK constraint is the
  database-level guard; Zod is the API-level guard. Do both.
- **`due_date` is `TEXT` in `YYYY-MM-DD` form** — a calendar date, not a timestamp. A
  planner's "due Thursday" has no time-of-day and no timezone; storing it as a UTC
  timestamp creates off-by-one-day bugs the moment the user travels. Compute "today" in the
  user's timezone with `new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date())`,
  which returns exactly `YYYY-MM-DD` and works in the Workers runtime.

### 3.1 `users`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | ULID |
| `telegram_id` | TEXT UNIQUE NOT NULL | **Stored as TEXT**, not INTEGER. Telegram IDs are documented as potentially exceeding 32-bit and, for some chat types, 52-bit — text avoids the whole class of precision bugs. |
| `username` | TEXT NULL | Mutable on Telegram's side; never use as an identifier |
| `first_name` | TEXT NULL | |
| `last_name` | TEXT NULL | |
| `language_code` | TEXT NULL | |
| `timezone` | TEXT NOT NULL DEFAULT `'Europe/Prague'` | IANA name |
| `reminders_enabled` | INTEGER NOT NULL DEFAULT 1 | boolean |
| `reminder_hour` | INTEGER NOT NULL DEFAULT 9 | 0–23, local to `timezone` |
| `last_digest_date` | TEXT NULL | `YYYY-MM-DD`, makes the daily digest idempotent |
| `created_at`, `updated_at`, `last_seen_at` | INTEGER | |

### 3.2 `inbox_items`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `user_id` | TEXT NOT NULL FK → users | |
| `title` | TEXT NOT NULL | First line of the message, trimmed to 500 chars |
| `body` | TEXT NULL | Remainder of a multi-line message. The brief omitted this; without it, pasting a paragraph into the bot loses everything after the first line. |
| `type` | TEXT NOT NULL DEFAULT `'note'` | `task` \| `idea` \| `note` |
| `status` | TEXT NOT NULL DEFAULT `'new'` | `new` \| `processed` |
| `source` | TEXT NOT NULL DEFAULT `'bot'` | `bot` \| `miniapp` |
| `telegram_message_id` | INTEGER NULL | Lets the bot edit its own confirmation message later |
| `converted_task_id` | TEXT NULL FK → tasks | |
| `converted_project_id` | TEXT NULL FK → projects | |
| `processed_at` | INTEGER NULL | |
| `created_at`, `updated_at`, `deleted_at` | INTEGER | |

**Why the conversion links matter:** the brief said "convert to task / convert to project"
without saying what happens to the inbox item. Locked answer: the item is **marked
`processed` and linked**, never deleted. Provenance is preserved, the conversion is
idempotent, and the future Weekly Review has something to review.

### 3.3 `tasks`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `user_id` | TEXT NOT NULL FK → users | |
| `title` | TEXT NOT NULL | 1–500 chars |
| `notes` | TEXT NULL | Missing from the brief; a task with nowhere to put detail gets abandoned |
| `status` | TEXT NOT NULL DEFAULT `'todo'` | `todo` \| `in_progress` \| `done` \| `blocked` |
| `priority` | TEXT NOT NULL DEFAULT `'medium'` | `high` \| `medium` \| `low` |
| `due_date` | TEXT NULL | `YYYY-MM-DD` |
| `project_id` | TEXT NULL FK → projects, ON DELETE SET NULL | |
| `position` | REAL NOT NULL | Manual ordering within a status column |
| `source_inbox_id` | TEXT NULL | Provenance |
| `created_at`, `updated_at`, `completed_at`, `deleted_at` | INTEGER | |

**Status/`completed_at` invariant:** setting `status = 'done'` sets `completed_at = now()`;
moving *away* from `done` clears it back to NULL. Enforce this in one place (a single
`applyTaskStatus()` helper) so the bot, the API and any future code path cannot diverge.

### 3.4 `projects`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `user_id` | TEXT NOT NULL FK → users | |
| `title` | TEXT NOT NULL | |
| `goal` | TEXT NULL | |
| `status` | TEXT NOT NULL DEFAULT `'active'` | `active` \| `paused` \| `done` \| `archived` |
| `due_date` | TEXT NULL | `YYYY-MM-DD` |
| `notes` | TEXT NULL | |
| `position` | REAL NOT NULL | |
| `source_inbox_id` | TEXT NULL | |
| `created_at`, `updated_at`, `completed_at`, `deleted_at` | INTEGER | |

Deleting a project soft-deletes it and sets `project_id = NULL` on its tasks. Tasks are never
cascade-deleted — losing tasks because a project was tidied away is unforgivable in a
planner.

### 3.5 `processed_updates`

| Column | Type |
|---|---|
| `update_id` | INTEGER PK |
| `created_at` | INTEGER |

Telegram redelivers webhook updates that don't get a prompt `200`. Without deduplication,
one slow response produces duplicate inbox items. Check-and-insert before handling; the cron
job prunes rows older than 24h.

### 3.6 Indexes

```
users(telegram_id) UNIQUE
inbox_items(user_id, status, created_at DESC)
tasks(user_id, status, position)
tasks(user_id, project_id)
tasks(user_id, due_date)
projects(user_id, status, position)
```

### 3.7 Designed-for extensions (do NOT build now)

The schema must accept these additively — new tables plus nullable FK columns, never a
rewrite:

- `areas` → nullable `area_id` on `tasks` and `projects`
- `resources`, `wishlist_items`, `idea_bank_items` → same shape as `inbox_items`
- `habits` + `habit_entries`
- `weekly_reviews` referencing completed tasks by date range
- Archive → already possible via `deleted_at` + `status = 'archived'`

**Rules that keep this true:** every new column is nullable or has a default; no column is
ever renamed or repurposed; no migration is ever edited after being applied; migrations are
checked into git and applied via `wrangler d1 migrations apply`.

---

## 4. Authentication — LOCKED

### 4.1 Mechanism

Every Mini App request carries `Authorization: tma <raw initData string>`.

Server-side verification, on **every** request (stateless — no session store, which suits
Workers and removes a whole category of bugs):

1. Parse the raw query-string into pairs. **Keep the raw string** — re-serialising a parsed
   object reorders and re-encodes it and the hash will not match. This is the single most
   common initData bug.
2. Remove `hash`; sort remaining pairs by key; join as `key=value` with `\n`.
3. `secret = HMAC_SHA256(key: "WebAppData", data: BOT_TOKEN)` — note the argument order;
   the key is the literal string `"WebAppData"`, the message is the bot token.
4. `expected = HMAC_SHA256(key: secret, data: dataCheckString)`, hex-encoded.
5. Compare against `hash` in **constant time**.
6. Reject if `auth_date` is more than **24 hours** old.

Use WebCrypto (`crypto.subtle`) — available in the Workers runtime. A tampered, replayed or
stale payload returns `401` with `{"error":{"code":"invalid_init_data"}}`. The Mini App
handles `401` by showing "Session expired — close and reopen the app", not by retrying.

Telegram's Ed25519 `signature` field (for third-party validation without the bot token) is
**not needed** — we hold the bot token. Don't implement it.

### 4.2 The tenancy rule — the most important line in this document

> **`user_id` is derived from verified `initData` and nothing else. No endpoint accepts a
> user ID in a path, query string, or body — ever.**

Implement this structurally, not by discipline: the auth middleware attaches `c.get('user')`,
and all data access goes through a `scopedDb(userId)` module whose every function injects
`eq(table.userId, userId)`. Raw `db.select()` calls inside route handlers are a code smell to
be rejected in review.

Cross-tenant access returns **404, not 403** — a 403 confirms the record exists.

**Required test:** for every resource endpoint, create two users, and assert that user B
receives 404 for every one of user A's records. This test is the deliverable that proves the
"multi-user without a rewrite" requirement was actually met.

### 4.3 Bot-side identity

Bot updates are authenticated by the webhook itself: register with `secret_token`, and reject
any request whose `X-Telegram-Bot-Api-Secret-Token` header does not match. The Telegram user
comes from `ctx.from.id` → upsert into `users`.

### 4.4 Secrets

`BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` live in `wrangler secret put` — never in
`wrangler.jsonc`, never in git, never in a log line. Add a `.dev.vars` to `.gitignore` and
ship a `.dev.vars.example`. Any log statement that could contain raw `initData` or a token is
a bug.

---

## 5. API contract — LOCKED

Base `/api`. JSON in, JSON out, camelCase. Timestamps serialise as ISO-8601 UTC strings;
`dueDate` serialises as `YYYY-MM-DD`. Every request body validated with Zod before touching
the database.

**Error shape**, uniform across all endpoints:

```json
{ "error": { "code": "validation_failed", "message": "Human-readable", "details": {} } }
```

Status codes: `400` malformed · `401` bad/expired initData · `404` not found *or not yours* ·
`409` conflicting state (e.g. already-converted inbox item) · `422` failed validation ·
`429` rate-limited · `500` unexpected (never leak internals).

### 5.1 Endpoints

```
GET    /health                       no auth; returns { ok, version, dbOk }

GET    /api/me                       user + counts { inboxNew, tasksTodo, tasksOverdue, projectsActive }
PATCH  /api/me                       { timezone?, remindersEnabled?, reminderHour? }

GET    /api/inbox                    ?status=new|processed|all &limit &cursor
POST   /api/inbox                    { title, body?, type? }
PATCH  /api/inbox/:id                { title?, body?, type? }
DELETE /api/inbox/:id                soft delete
POST   /api/inbox/:id/convert        { target: "task"|"project", ...field overrides }
                                     → creates entity, marks item processed + linked,
                                       returns { item, task } or { item, project }
                                     → 409 if already processed, with the existing link

GET    /api/tasks                    ?status &projectId &due=today|overdue|week &q &limit &cursor
POST   /api/tasks                    { title, notes?, status?, priority?, dueDate?, projectId? }
GET    /api/tasks/:id
PATCH  /api/tasks/:id                any subset of fields
DELETE /api/tasks/:id                soft delete
POST   /api/tasks/reorder            { status, orderedIds: [] }   (stretch — see §9)

GET    /api/projects                 ?status
POST   /api/projects                 { title, goal?, status?, dueDate?, notes? }
GET    /api/projects/:id             → project + its tasks
PATCH  /api/projects/:id
DELETE /api/projects/:id             soft delete; its tasks get projectId = null

POST   /telegram/webhook             secret-token header required
```

### 5.2 Conventions

- **Pagination:** cursor-based on the ULID (`?cursor=<lastId>`), `limit` default 50, max 200.
  Responses: `{ "items": [...], "nextCursor": "01J..." | null }`. Offset pagination is not
  acceptable — it breaks under concurrent inserts.
- **Sorting** (tasks list default): `due_date` ascending with NULLs last, then priority
  (high→low), then `position`. Make it explicit in SQL; don't rely on insertion order.
- **`PATCH` is a partial update.** An absent key means "unchanged"; an explicit `null` means
  "clear it". Zod schemas must distinguish these — `.optional()` vs `.nullable()` — because
  "remove the due date" and "don't touch the due date" are different user intentions.
- **Rate limiting:** a simple per-user cap (e.g. 120 req/min) returning `429`. Cheap
  insurance; the app is on the public internet with a guessable URL.

---

## 6. Bot behaviour — LOCKED

Webhook mode only (no long polling — Workers have no long-lived process). **Always return
`200` fast**; do the work, catch every error, and answer the user with a generic apology
rather than propagating a failure into a Telegram retry loop.

### 6.1 Commands

| Command | Behaviour |
|---|---|
| `/start` | Upsert user by `telegram_id`, refresh name fields, set `last_seen_at`. Greet. Inline keyboard with a `web_app` button: **📋 Open Planner**. On first-ever registration, a one-line "just send me any message and it lands in your Inbox" hint. |
| `/app` | The open button on its own |
| `/inbox` | Count of `new` items + the most recent 5 titles + open button |
| `/today` | Tasks overdue or due today (in the user's timezone), grouped, max 15, with an open button |
| `/help` | Short command list |
| `/settings` | Current timezone + reminder hour, with a note that they're changed in the Mini App |

Register all of these via `setMyCommands` in the setup script (§10.2) so they appear in
Telegram's menu — otherwise the client has to remember they exist.

### 6.2 Plain text → Inbox

Any non-command text message:

1. Create `inbox_items` row: `status='new'`, `type='note'`, `source='bot'`, first line →
   `title` (≤500 chars), remainder → `body`, `telegram_message_id` stored.
2. Reply: `✅ Saved to Inbox` plus an inline keyboard:
   - Row 1: `📝 Note ✓` · `💡 Idea` · `✅ Task` (the current type marked with ✓)
   - Row 2: `🗑 Delete` · `📋 Open Planner`
3. `callback_data` format: `ib:<action>:<ulid>` — 31 bytes, well inside the 64-byte limit.
4. On a type callback: update `type`, **edit the existing message's keyboard** to move the ✓,
   and call `answerCallbackQuery` (without it Telegram shows a spinner until timeout).
5. On delete: soft-delete and edit the message to `🗑 Deleted`, keyboard removed.

Setting type to `task` here does **not** create a Task — it tags the inbox item so the Mini
App's processing pass is faster. Conversion is a deliberate act in the Mini App.

### 6.3 Message edge cases — all required

| Input | Behaviour |
|---|---|
| Photo / document / voice / video with a caption | Save the caption as an inbox item; reply noting the attachment itself wasn't saved |
| Same, without a caption | Polite "I can only handle text right now" — **never** silently drop |
| Sticker, poll, location, contact | Same polite decline |
| Forwarded text message | Treat as normal text |
| Message > 4000 chars | Title = first 500, body = the rest, truncated at 10,000 with a "…(truncated)" marker |
| Empty/whitespace-only | Ignore, no DB write |
| Edited message | Ignore |
| Message in a group chat | Ignore entirely — this is a private-chat bot. Also set bot privacy mode ON in BotFather. |
| Callback for a deleted/foreign item | `answerCallbackQuery` with "This item no longer exists" |

### 6.4 Reminders (Milestone 5, stretch)

Cron trigger `*/15 * * * *`:

1. Prune `processed_updates` older than 24h.
2. For each user with `reminders_enabled`: compute their local date and hour. If
   `hour === reminder_hour` **and** `last_digest_date !== today`, send a digest of overdue +
   due-today tasks, then set `last_digest_date = today`.

The `last_digest_date` guard is what makes this idempotent — a cron that fires twice, or a
retry, must never double-send. Skip the message entirely if there is nothing due; a daily
"you have 0 tasks" notification is how a user mutes a bot.

---

## 7. Mini App — LOCKED behaviour, YOUR CALL on visual detail

### 7.1 Required Telegram integration

Every one of these is a real defect if missed:

- `WebApp.ready()` and `WebApp.expand()` on mount.
- **`WebApp.disableVerticalSwipes()`** — without it, scrolling a task list drags the app
  closed. This is the single most common reason a Mini App feels broken.
- `WebApp.BackButton` — show it on detail views, hide on the tab roots, wire to navigation.
- `WebApp.MainButton` for the primary action in create/edit sheets, with `showProgress()`
  during submission.
- `WebApp.HapticFeedback` — `impactOccurred('light')` on completing a task,
  `notificationOccurred('success')` on save.
- **`WebApp.showConfirm()`** for destructive actions — never `window.confirm`, which can hang
  the Telegram WebView.
- Respect `viewportStableHeight` and the safe-area insets; the bottom tab bar must not sit
  under the iPhone home indicator.
- `setHeaderColor` / `setBackgroundColor` to match the theme.

### 7.2 Structure

Three tabs, bottom bar. Routing via `HashRouter` (React Router) — hash routing is reliable
inside the WebView and gives working back-navigation for `BackButton`.

**Inbox tab** — list of `status=new` items, newest first. Each card: title, body preview,
type chip, relative time. Actions: **Convert to Task** (opens a prefilled sheet: title
carried over, priority/due/project editable), **Convert to Project**, change type, delete
(with confirm). A "Processed" toggle reveals the history.

**Tasks tab** — grouped by status (`todo`, `in_progress`, `blocked`, `done` collapsed by
default). Each row: checkbox, title, priority dot, due-date chip (red when overdue), project
chip. Tapping the checkbox completes it **optimistically**. Tapping the row opens the edit
sheet. Filters: project, status, due (all / today / overdue / this week). Free-text search.

**Projects tab** — cards with title, status chip, goal, and an `n/m tasks done` progress bar.
Opening one shows its header plus its task list, with inline task creation prefilled to that
project.

### 7.3 Theming

Telegram injects `--tg-theme-bg-color`, `--tg-theme-text-color`, `--tg-theme-hint-color`,
`--tg-theme-button-color`, `--tg-theme-secondary-bg-color` and friends. Map these into
Tailwind v4's `@theme` block and use them throughout. **Do not hardcode colours** — the app
must look native in both Telegram light and dark, and re-render on `themeChanged`.

### 7.4 Non-negotiable UX states

Every list has: a loading skeleton (not a spinner), an empty state with one line of useful
copy ("Nothing in your inbox — send the bot a message"), and an error state with a Retry
button. Every mutation is optimistic with rollback and a toast on failure. Every destructive
action confirms. Any screen that can show a raw error string to the user is a defect.

---

## 8. Repository structure — LOCKED

```
telegram-planner/
├── package.json                 npm workspaces: root + web
├── wrangler.jsonc               Worker config: D1 binding, assets, cron, vars
├── drizzle.config.ts
├── migrations/                  generated SQL, checked in, never edited after apply
├── src/                         the Worker (API + bot + cron in one deployable)
│   ├── index.ts                 fetch() + scheduled() entrypoints
│   ├── db/{schema.ts,client.ts,scoped.ts}
│   ├── auth/{initData.ts,middleware.ts}
│   ├── api/{me.ts,inbox.ts,tasks.ts,projects.ts}
│   ├── bot/{index.ts,commands.ts,messages.ts,callbacks.ts,keyboards.ts}
│   ├── cron/reminders.ts
│   └── lib/{ids.ts,dates.ts,errors.ts,position.ts}
├── shared/
│   ├── schemas.ts               Zod — the single source of truth for both sides
│   └── types.ts
├── web/                         Vite React Mini App → builds to web/dist
│   └── src/{app,api,components,features/{inbox,tasks,projects},lib,styles}
├── test/
│   ├── auth.test.ts             initData: valid / tampered / stale / malformed
│   ├── tenancy.test.ts          user B gets 404 on every one of user A's records
│   ├── inbox.test.ts           conversion, idempotency, 409 path
│   ├── tasks.test.ts           status ↔ completed_at invariant, filters, sorting
│   └── dates.test.ts           timezone "today" logic across DST and offsets
├── scripts/setup-telegram.ts    setWebhook + setChatMenuButton + setMyCommands
├── DECISIONS.md
└── README.md
```

Flat and boring on purpose. **No** Docker, no Turborepo/Nx, no `src/services/` +
`src/repositories/` + `src/controllers/` layering over four database tables, no barrel-file
mazes, no dependency injection container. If a file needs a comment explaining why the
abstraction exists, the abstraction should not exist.

---

## 9. Milestones and acceptance criteria — LOCKED

Each milestone ends with a report: what's done, what the client can test *right now*, what's
next, and any decision that changed. Commit per milestone with a real message.

### M0 — Skeleton on a live HTTPS URL
Worker + Hono + wrangler deploying to `*.workers.dev`. `/health` returns `{ok:true}`. Vite
Mini App builds and is served from the same origin at `/`. CI-less but scripted:
`npm run deploy` works end to end.
**Accept:** the client opens the `workers.dev` URL on his phone and sees a page. **And**
`setWebhook` against that URL succeeds (§2.1 — verify this here, not later).

### M1 — Schema and migrations
Drizzle schema for all five tables, generated migration applied to remote D1, seed script
creating a demo user with sample data.
**Accept:** `wrangler d1 execute --remote --command "select name from sqlite_master"` lists
every table and index.

### M2 — Auth and API
initData verification, `scopedDb`, all endpoints in §5, Zod validation, uniform errors,
rate limiting. Tests in `test/` passing, including `tenancy.test.ts`.
**Accept:** `npm test` green; the tenancy test demonstrably fails if the `user_id` filter is
removed from any one query (verify this by trying it — a test that can't fail proves nothing).

### M3 — Bot
All commands, plain-text capture, inline type keyboard, every edge case in §6.3, webhook
secret verification, update deduplication.
**Accept:** client sends "buy milk" → sees the confirmation with buttons → taps **Idea** →
the ✓ moves. `/inbox` shows the item. Sending a sticker gets a polite decline, not silence.

### M4 — Mini App
All three tabs, full CRUD, conversion flow, filters, all Telegram integration in §7.1,
theming, all four UX states.
**Accept:** from the client's phone, in one session: capture via bot → open app → convert to
task with a due date → assign to a new project → mark done → confirm it moved to Done and
`completed_at` is set. Scrolling a long list does **not** close the app. The app looks correct
in both light and dark Telegram themes.

### M5 — Reminders, polish, handover
Cron digest per §6.4, `processed_updates` pruning, `/settings`, README + runbook.
**Accept:** the client sets his reminder hour, and gets exactly one digest the next morning —
not zero, not two.

### Stretch — only if M0–M5 are genuinely finished
Drag-and-drop kanban reordering (`POST /api/tasks/reorder`), recurring tasks, quick-add
natural-language dates. **Do not start any of these early.** A rock-solid three-tab app beats
a half-finished kanban.

---

## 10. Deployment and operations

### 10.1 Environments
Two Workers, two D1 databases, **two bots**: `planner-dev` / `@..._dev_bot` and `planner` /
`@..._bot`. The dev bot costs nothing and means development never breaks the client's working
bot. Local iteration via `wrangler dev` with `.dev.vars`; point the dev bot's webhook at a
deployed `planner-dev` rather than fighting with tunnels.

### 10.2 `scripts/setup-telegram.ts`
Idempotent, run after each deploy, takes the target env:
`setWebhook` (with `secret_token` and `allowed_updates: ["message","callback_query"]`) ·
`setChatMenuButton` (persistent **Open Planner** button next to the text field) ·
`setMyCommands`. Print `getWebhookInfo` at the end so failures are visible immediately.

### 10.3 Runbook (goes in the README, written for a non-technical reader)
- How to deploy a change (one command).
- How to rotate the bot token if it leaks.
- **"The bot stopped responding"** → check `getWebhookInfo` for `last_error_message`, check
  `wrangler tail`, redeploy.
- How to back up: `wrangler d1 export` — and put it in a **weekly cron or a calendar
  reminder**. D1 is managed but the client's planner data is his; an export he never takes is
  not a backup.
- **A worked example of adding the `areas` table end to end** — schema → migration → API →
  Mini App. This is the proof that "extensible without a rewrite" is real, and it's what the
  next iteration starts from.

### 10.4 Observability
`console.log` structured JSON (Workers logs are queryable), a request ID per invocation, and
every caught error logged with context. Never log tokens or raw `initData`.

---

## 11. Explicitly out of scope

Unchanged from the original brief, restated so there is no ambiguity:

- Areas, Resources, Archive, Wishlist, Idea Bank, Habits, Weekly Review — **schema must
  accommodate them; do not build them**
- Any AI or LLM integration
- Billing, admin panel, user-management dashboard, onboarding for outside users
- Marketing site, landing page, public launch
- Web app outside Telegram, native apps, desktop
- File/photo attachments (beyond capturing captions), voice transcription
- Sharing, collaboration, comments, notifications between users
- Analytics, A/B testing, feature flags
- Internationalisation — English UI only

Plus these implementation anti-goals: no microservices, no GraphQL, no Redis, no message
queue, no Docker, no Kubernetes, no ORM abstraction layer on top of the ORM, no custom
component library, no CSS-in-JS runtime, no state management library beyond TanStack Query.

---

## 12. What the client must supply

Ask for these **in one message**, at the point of first need — not one at a time, and not
before you need them.

| # | Item | Needed at | How to get it |
|---|---|---|---|
| 1 | Cloudflare account + API token (Workers Scripts: Edit, D1: Edit, Account Settings: Read) | **M0** | Give the exact click path: dash.cloudflare.com → My Profile → API Tokens → Create Token → Edit Cloudflare Workers template |
| 2 | Bot token for the production bot | **M3** | BotFather → `/newbot` → pick a name and a `@..._bot` username |
| 3 | Bot token for the dev bot | **M3** | Same, `@..._dev_bot` |
| 4 | Confirm timezone (`Europe/Prague`) and default reminder hour (09:00) | M5 | One-line answer |

You will also need the client to do two BotFather clicks himself, once, at M4 — **document
them precisely**: `/setmenubutton` (or run `setChatMenuButton` from the setup script) and
`/setprivacy` → Enable.

**Everything else is your decision.** Do not ask about naming, folder layout, library minor
versions, colour choices, copy wording, or how to structure a component. Decide, log it in
`DECISIONS.md` in one line, and keep moving.

---

## 13. Working agreement

1. **Batch your questions.** One message with everything you need, not a drip of blocking
   asks. If something is blocking and unanswered, build around it and flag it.
2. **Reversible decisions don't need permission.** Anything you can change in under an hour,
   just do.
3. **Flag a wrong lock, don't route around it.** If §2 or §3 turns out to be a mistake, say
   which decision, why it fails, and what you propose. Don't silently swap the ORM.
4. **`DECISIONS.md`**: one line per non-obvious choice. Future-you and future-iterations read
   this.
5. **Milestone reports** are for a non-technical reader: what works, what to test on your
   phone, what's next. Not a changelog.
6. **Ship vertical slices.** Inbox working end-to-end beats three half-built tabs.
7. **The client is the only user, and he will notice everything.** A 400ms hitch, a task list
   that jumps on refresh, a keyboard covering the save button — these matter more than test
   coverage percentages.

---

## 14. Definition of done

The whole project is done when **all** of these are true:

- [ ] Client sends a message to the bot from his phone and it appears in the Mini App Inbox
- [ ] He converts an inbox item to a task with a due date and a project, in under 15 seconds
- [ ] He completes a task and it moves to Done with `completed_at` recorded
- [ ] All three tabs load in under 1 second on mobile data
- [ ] The app looks native in both Telegram light and dark themes
- [ ] Scrolling never accidentally closes the app
- [ ] A second Telegram account can `/start` the bot and gets a completely separate, empty
      planner — with the tenancy test proving no data crosses over
- [ ] The bot survives a sticker, a photo, a 10,000-character paste, and a duplicate webhook
      delivery without producing a bad row or an unhandled error
- [ ] `npm test` is green and includes the auth, tenancy, and date-logic suites
- [ ] README lets a non-technical reader deploy, back up, and recover the app
- [ ] `DECISIONS.md` explains every deviation from this spec
- [ ] Adding an `areas` table is documented as a worked example, and the schema needs no
      changes to accept it

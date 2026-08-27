# Roadmap — What's Next

Where the planner stands after v1.0.0, and what's worth building next. Ordered by
**value per unit of effort**, not by what's most fun to build.

Companion docs: [FEATURES.md](FEATURES.md) (what it does today) ·
[DESIGN.md](DESIGN.md) (how it looks, and its rough edges) ·
[telegram-planner-spec.md](telegram-planner-spec.md) (how it's built).

---

## 0. Honest baseline (measured, 2026-08-25)

| Metric | Today | Verdict |
|---|---|---|
| API response (warm, incl. DB check) | **~85–90 ms** | Good. Most of it is network RTT to the edge. |
| Cold Worker start | single-digit ms | Non-issue — this is why we chose Workers. |
| App shell HTML | 537 bytes | Trivial. |
| JS bundle | **294 KB raw / 92 KB gzipped** | The main weight. ~1.5–2 s to first paint on slow mobile data. |
| CSS bundle | 17 KB / 4 KB gzipped | Fine. |
| Requests on cold open | 2 sequential (`/api/me`, then the tab's list) | Each shows a skeleton first. |
| DB writes per API request | **1, always** | The biggest structural inefficiency — see §1.1. |
| Tests | 55 passing | Solid foundation for refactoring safely. |

**The honest summary:** the backend is fast and the architecture is sound. What makes
the app *feel* slower than it is: (a) every cold open shows loading skeletons before
showing content, (b) the JS bundle is bigger than it needs to be, and (c) every request
does a database write it usually doesn't need to.

---

## 1. Wave 1 — Speed & smoothness

> **Status: 1.1–1.4 shipped 2026-08-26.** Measured results and two bugs found along
> the way are recorded inline below. Remaining: 1.5 (bundle), 1.6 (boot requests),
> 1.7 (smoothness details).

Highest impact, lowest risk. This is where I'd start. Estimated total: **1–2 days.**

### 1.1 Stop writing to the database on every read ⭐ ✅ *shipped*

**Problem:** [src/auth/middleware.ts](src/auth/middleware.ts) calls `upsertTelegramUser`
on **every** API request — so loading a task list performs a database *write* to refresh
`last_seen_at`. Writes are slower than reads, and they're the scarcer resource on D1's
free tier (100k/day vs 5M reads).

**Fix:** look the user up read-only; only write when something actually changed (name,
username) or `last_seen_at` is more than ~1 hour stale. Falls back to the current
insert-on-conflict path for genuinely new users.

**Shipped.** Auth now resolves the user read-only and writes only when the profile
changed or `last_seen_at` is over an hour stale. **Verified live: 8 consecutive API
requests produced zero user-table writes** (previously 8). Covered by `test/users.test.ts`.

### 1.2 Persist the query cache — the app opens with content, not skeletons ⭐ ✅ *shipped*

**Problem:** every time you open the Mini App, TanStack Query starts empty, so you see
shimmering skeletons for ~200–400 ms before anything appears. For an app you open ten
times a day, this is *the* thing that makes it feel slow.

**Fix:** add `@tanstack/query-sync-storage-persister` + `PersistQueryClientProvider`
(localStorage). The app then renders your last-known inbox/tasks **instantly** on open
and quietly revalidates behind them.

**Shipped**, at +1.5 KB gzip. Cache is scoped per Telegram user (two accounts on one
device never see each other's rows) and busted by app version. Verified by killing the
API entirely and reloading: the app opens instantly with the last-known list and an
"Offline — showing your last saved view" banner, rather than an error screen.

**Two real bugs surfaced while testing this** — both would have bitten on flaky mobile
data, and neither was visible without actually pulling the plug:

1. *A failed refetch persisted over good cached data*, leaving the next cold open with
   nothing. Fixed by only dehydrating queries whose status is `success`.
2. *Lists checked `isError` before checking for data*, throwing away usable cache the
   moment a background refresh failed. Fixed via a shared `listState()` helper — data
   always wins.

Worth recording for future work: **when the device is offline React Query pauses the
fetch rather than failing it** (`fetchStatus: 'paused'`, `status` stays `success`). So
`isError` never fires for a query that holds data, and a query *without* data sits at
`pending` forever — which would have rendered a skeleton that never resolves. Both cases
are now handled explicitly in `web/src/components/States.tsx`.

### 1.3 Fix the cache-nuking on convert ✅ *shipped*

**Problem:** [web/src/api/hooks.ts:224](web/src/api/hooks.ts) calls
`qc.invalidateQueries()` with no arguments in `useConvertInbox` — invalidating
*everything*, triggering a refetch storm after every conversion.

**Shipped.** Now invalidates only the keys that actually changed, matching every other
mutation.

### 1.4 Prefetch the adjacent tabs ✅ *shipped*

**Problem:** switching Inbox → Tasks always shows a skeleton on first visit.

**Shipped** as `usePrefetchTabs()`, deferred 300 ms after boot so it never competes with
the first screen's own fetch. Verified: all four queries are warm while still on the
Inbox tab.

### 1.5 Shrink the bundle

Current 92 KB gzip breaks down roughly as React (~45 KB) + TanStack Query (~13 KB) +
React Router (~20 KB) + app code (~14 KB).

- **Drop `react-router-dom`** (~20 KB) — the app has four routes and already uses hash
  routing. A ~40-line `useHash()` hook replaces it entirely. Best size-to-effort ratio.
- **Preload the JS** from the HTML shell (`<link rel="modulepreload">`) so it starts
  downloading before the parser reaches the script tag.
- Optional: code-split the project detail route (rarely the first screen).

**Expected:** ~70 KB gzip, meaningfully faster first paint on mobile data.
**Effort:** 2–3 hours for the router removal.

### 1.6 Collapse the two boot requests into one

`/api/me` (for the tab badge) and the tab's list are sequential. Either embed the counts
in the list responses, or add a single `/api/bootstrap` returning user + counts + first
page of inbox. Saves one full round trip on open.
**Effort:** ~1 hour. Do this *after* 1.2, since persistence may make it unnecessary.

### 1.7 Smoothness details

- **Skeleton → content crossfade** (150 ms) instead of a hard swap, so lists don't "pop."
- **Debounce the task search** (currently fires a query per keystroke) — 250 ms.
- **`content-visibility: auto`** on list rows for cheaper scrolling on long lists.
- **Respect `prefers-reduced-motion`** across all animations.

---

## 2. Wave 2 — Design upgrade

Depends on taste more than engineering. [DESIGN.md §9](DESIGN.md) lists all eleven known
rough edges; these are the five with the highest visual return.

### 2.1 Replace emoji with a real icon set ⭐ ✅ *shipped 2026-08-26*

Emoji in the tab bar and buttons render differently on every OS and can't be weighted or
recolored. A small inline SVG set (~12 icons, stroked, `currentColor`) instantly makes
the app look designed rather than assembled. **~3 KB, half a day.**

### 2.1b Grayscale design pass ✅ *shipped 2026-08-26*

The client's own idea, done as a tonal ramp mixed with `color-mix(in oklab, ...)` from
the user's own Telegram bg/text colours rather than fixed hex -- inverts correctly in
dark themes. Urgency/priority/status now read through tone and fill instead of hue
(overdue inverts to solid ink, priority is solid/mid/hollow). Side effect: colour-blind
safe, which the old red/amber/green scheme wasn't. One token (`--color-urgent`) brings
colour back if overdue ever needs to shout.

### 2.2 A proper date picker

The native `<input type="date">` looks foreign, especially in dark mode. A custom sheet
with **Today / Tomorrow / This weekend / Next week / Pick a date** covers ~90% of choices
in one tap and looks native. High everyday value.

### 2.3 Fix the segmented-control contrast in dark themes ✅ *shipped 2026-08-27*

The active option was `card` on a `surface` track — in some Telegram dark themes those
are nearly the same color, leaving only a shadow to distinguish them. **Shipped** as
part of the dark-theme pass below: the active option now inverts to ink-on-paper
(`bg-accent`), matching the Quick-win toggle and MainButton, and the track has a
hairline border.

### 2.3b Dark-theme legibility pass ✅ *shipped 2026-08-27*

Client feedback from an iPhone: the dark theme reads as an undifferentiated black field —
cards, sheets and rows all sit on `bg` with borders too faint to see. Two causes, both
fixed:

- **A latent bug:** the `@supports not (color-mix)` fallback was written as a nested
  `@theme`, which Tailwind hoists out of its `@supports` wrapper — so the flat
  `--tg-theme-*` fallback palette was overriding the real `color-mix` ramp on *every*
  device, not just old WebViews. Now a plain conditional `:root` rule.
- **The ramp itself:** `initTelegram()` sets `data-theme` from `tg.colorScheme`; under a
  dark theme the grey mix percentages roughly double and `card` lifts one step off the
  page. Structural hairline borders (`--color-line`) added to every card, row, sheet and
  the segmented track. Light themes are visually unchanged.

Verified in the browser harness (simulated pure-black theme) in both modes; **still
needs a check on Andrii's actual iPhone via `@lilplanner_dev_bot`** before promoting —
the textbook case for the §4.3 staging habit.

### 2.4 Unify the destructive-action pattern

Task deletion uses a floating pill above the tab bar; project deletion uses an in-sheet
button. The in-sheet version is better — standardize on it.

### 2.5 Swipe gestures on task rows

Swipe right to complete, left to delete — the interaction people expect from a mobile
list, and it removes a tap from the most common action. Pairs well with haptics, which
are already wired.

### Also worth considering

- Motion on route/tab changes (currently hard cuts).
- A first-run empty state for the Inbox that actually teaches capture.
- A collapsed "Done · n" section inside project detail, for consistency with the Tasks tab.
- Pull-to-refresh (cheap with TanStack Query, and expected on mobile).

---

## 3. Wave 3 — New features

Tiered by value-to-effort. **Tier 1 is where the real daily-use wins are.**

### 3.0 Personalized home dashboard ⭐⭐ ✅ *shipped 2026-08-26*

Real feedback from a friend testing the app: the thing they wanted most was a **home
screen tuned to "what do I do right now,"** not a flat task list they have to filter
themselves — separate views for what's due today, what's overdue, and quick
5–15-minute wins that fit into a spare moment. They flagged it as "maybe unnecessary"
but "much more convenient" — that's the exact texture of feedback worth listening to:
not a nice-to-have feature request, a description of the friction they actually hit.

This is also the single strongest idea across the whole roadmap — stronger than my own
Tier 3 "smart digest" sketch below, which this supersedes (a persistent screen beats a
one-off message). **Recommend promoting this above the rest of Tier 1.**

**What it looks like:** a new **Home** tab (first tab, replacing the current
"land on Inbox" default) with three or four sections, most-urgent first:

```
🔴 Overdue (3)
  • Renew passport            (2 days overdue)
  • Call the dentist          (1 day overdue)

📅 Due today (2)
  • Submit expense report
  • Pick up dry cleaning

⚡ Quick wins — 10–15 min (4)
  • Reply to Sam's email
  • Book the haircut
  • Water the plants
  • File the receipt

📥 3 new in your inbox                    [tap → Inbox]
```

- **Overdue** and **Due today** reuse the existing `due=overdue` / `due=today` filters —
  no backend change needed.
- **Quick wins** needs one new thing: a way to mark a task as "small." The simplest
  version is a boolean flag rather than an exact time estimate (estimating minutes is
  friction; a toggle isn't) — add `tasks.quick INTEGER (boolean) NOT NULL DEFAULT 0`,
  a nullable-with-default column, fully additive per the schema's own rules (§3.7 of the
  spec). Exposed as a "⚡ Quick (~15 min)" toggle in `TaskSheet`, and a small lightning
  badge on the row in the Tasks tab.
  - Quick-win section shows: `status != done`, `quick = true`, not already in
    Overdue/Today (so nothing is listed twice), sorted by priority then due date,
    capped at ~5.
- **Inbox nudge** is just the existing `counts.inboxNew` from `/api/me`, one line,
  tappable straight into the Inbox tab.
- Empty sections collapse (a day with nothing overdue shouldn't show an empty "Overdue"
  header) — same `EmptyState`-adjacent pattern already used elsewhere.
- Becomes the app's landing route; Inbox/Tasks/Projects shift to a 4-tab bar, or Home
  replaces Inbox as tab 1 with Inbox accessible from its nudge + a tab (needs one design
  call — see open question below).

**Scope:**
- Schema: `quick` column + migration (~30 min)
- API: accept/return `quick` on task create/patch, `quick=true` filter option on
  `GET /api/tasks` (~1 h)
- TaskSheet: toggle (~30 min)
- New Home screen: three aggregated queries + the layout above (~2–3 h)
- Tests: schema, API filter, tenancy coverage for the new field (~1 h)

**Resolved:** four tabs (Home / Inbox / Tasks / Projects), Home as the landing route.

**Shipped**, and it came in under the estimate. Notes on what was actually built:

- The `quick` flag is a plain additive column (`integer NOT NULL DEFAULT 0`) — migration
  `0001` is two lines and touched no existing data, exactly as §3.7 of the spec promised.
- Rather than three parallel list calls, the screen is fed by **one `/api/home`
  request**. Sections need a single shared notion of "today" (resolved in the user's
  timezone) and need to de-duplicate against each other, and both are the server's job.
  This also lands roadmap item 1.6's goal for the landing screen.
- Completing a task from Home patches all three sections optimistically, so it feels
  identical to completing from the Tasks tab.
- Covered by `test/home.test.ts`: section grouping, no-task-appears-twice,
  done-tasks-excluded, empty-for-new-user, tenancy, and auth.

**Phase 1 (2026-08-26): real usage revealed the default was wrong.** 5 of 11 live tasks
had no due date and were invisible on Home — the flagship screen failed for 2 of 3 real
users. Added High priority and No date sections (a task is claimed by exactly one
section, urgency first), Active projects with progress, and a streak chip in the
header (survives a day that hasn't finished yet, so it doesn't read 0 every morning).
Also fixed the actual cause of the quick-win flag's 0% adoption: the toggle sat below
the fold, hidden by the keyboard -- moved directly under the title.

**Phase 2 (2026-08-26): customisation, as agreed -- toggle + reorder only.** New
`/settings` screen: every section has a checkbox and up/down reorder, saves instantly,
Reset when changed from default. Deliberately no per-section config (Amazing Marvin is
the cautionary tale for infinite configurability). `home_layout` is a nullable JSON
column on `users`; NULL means "use the default."

### Tier 1 — small, high daily value

| Feature | Why | Effort |
|---|---|---|
| ~~Settings screen~~ ✅ | Shipped 2026-08-27 as part of Phase 2 (§3.0) — Home layout toggles plus reminder hour/digest toggle, same screen. | done |
| **Undo for deletes** ⭐ | Deletes are already *soft* — the data is still there. A 5-second "Undone?" toast would make deletion feel safe instead of scary. Needs one small restore endpoint. | ~3 h |
| **Natural-language due dates** | Typing "call mum tomorrow" and having `tomorrow` become the due date is the single biggest capture-speed upgrade. Parse a small set of phrases (today/tomorrow/mon–sun/next week/in N days). | ~4 h |
| **`/task` bot command** | Create a task directly from the bot, skipping the inbox round trip, for things you already know are tasks. | ~2 h |
| **Archive view** | `deleted_at` and `status='archived'` already exist; this is a read-only screen over data you already have. | ~3 h |

### Tier 2 — structural, genuinely useful

| Feature | Why | Effort |
|---|---|---|
| **Areas** | The spec's designed-for extension; the full recipe is already written in [README.md](README.md). Groups projects and tasks by life area (Work / Home / Health). | ~1 day |
| **Subtasks / checklists** | The most-requested planner feature in general. Add `parent_task_id` (nullable) — additive, no rewrite. | ~1 day |
| **Recurring tasks** | "Every Monday" is a real planner need. Needs a recurrence rule column plus generation logic in the existing cron. Design carefully — recurrence is where planners get complicated. | ~2 days |
| **Tags / labels** | Cross-cutting organization that doesn't fit the project hierarchy. New table + join table. | ~1 day |

### Tier 3 — bigger bets, do only if the daily habit sticks

- **Weekly review** — a guided Sunday flow over completed/overdue/stale items. The
  schema already anticipates it. This is the feature that turns a task list into a
  *system*, but it's only worth it once the daily habit is real.
- **Habits tracking** — `habits` + `habit_entries` tables were designed for.
- **Calendar view** — month grid of due dates.
- **Global search** across inbox, tasks, and projects at once.
- ~~Quick-add for today~~ — shipped 2026-08-26 as Home's "+ Today" button.
- ~~Smart digest~~ — superseded by §3.0's Home dashboard, which does this better as a
  persistent screen instead of a one-off message.

---

## 3.5 Open discussion (2026-08-26) — not yet built

Raised by the client for a future update; recorded here so the direction isn't lost
between sessions. None of this is built yet — decisions below are recommendations
awaiting a go-ahead, not commitments.

**Minimalistic black & white design.** Fits the app's existing "quiet chrome" principle
(§1 of [DESIGN.md](DESIGN.md)) — this is a tightening, not a rebuild. Recommendation:
grayscale everywhere *except one* deliberate signal color (red for overdue) rather than
pure B/W, since priority dots and overdue chips currently rely on color for scanability.
Pairs naturally with §2.1 (real icon set replacing emoji).

**Customization.** Broad as stated; recommend scoping the first pass to **which Home
sections show and in what order** rather than a general theming engine — highest value
per effort since Home is already section-based, and Telegram already themes the chrome.

**Competitive analysis.** Requested: what established planner apps have and why people
stay on them. Summary (Todoist: natural-language quick-add + streaks; Things 3: design
quality; TickTick: Pomodoro + habits + calendar bundled in one app; Sunsama: a daily
planning ritual; Habitica: full RPG gamification; Amazing Marvin: extreme
customization/plugins; Apple/Google/MS: zero-friction OS defaults). Pattern across the
ones with real loyalty: one clear "what do I do now" view (this app already has it —
Home), frictionless capture (already has it — the bot), and one distinctive hook. This
app's edge — living inside Telegram rather than being a separate app — is already
unusual among competitors and worth leaning into rather than diluting by chasing parity
on every feature above.

**Gamification.** Given the competitive scan, a light touch is the recommended starting
point: a daily/weekly completion streak and a simple "N tasks done this week" stat on
Home. Full RPG mechanics (Habitica-style) are polarizing for a tool that also holds
serious work — start light, expand only if it resonates.

**Resolved (2026-08-26):** B/W design shipped as the grayscale pass above (§2.1b).
Customisation shipped as Phase 2 above (§3.0), scoped exactly as agreed --
toggle + reorder only. Gamification's light-touch version shipped as the streak chip
(Phase 1). Competitive analysis was informational, no action needed.
Remaining open thread: whether gamification goes any further than the streak -- no
signal either way yet, leave it as is until real usage says otherwise.

---

## 3.6 Shipped outside the original roadmap (2026-08-26–27)

Real production data and real feedback drove work the roadmap didn't anticipate --
recorded here for completeness, not filed under a wave that didn't predict it.

- **EU data jurisdiction.** Migrated prod D1 to a jurisdiction=eu database (create +
  migrate + export/import + repoint, since jurisdiction is fixed at creation). Verified
  row-count-identical before/after.
- **Encryption at rest.** Task/inbox/project text content (title/notes/body/goal) is
  AES-256-GCM encrypted in the database -- protects against a leaked backup or raw SQL
  access, explicitly does not hide data from whoever holds `ENCRYPTION_KEY`. Search moved
  from SQL `LIKE` to in-app matching after decrypting (capped at 300 rows scanned).
  Zero-downtime migration via a legacy-plaintext fallback + one-time backfill script.
  **The key itself now needs the same backup discipline as the data** -- see §4.1.
- **Bug: "Can't create" showed no reason (Artem's report).** Every mutation's error
  handler discarded the real error and showed a fixed string; the server's own message
  was generic too. Fixed end to end -- the server now sends a specific, field-named
  reason, the client shows it verbatim. Also closed a real gap this surfaced: a create
  sheet's submit handler fired unconditionally regardless of the button's `enabled`
  state -- added a same-process guard so an invalid submit can't reach the network at all.
- **Bug: MainButton flickered while typing.** `useMainButton`'s effect depended on the
  `onClick` closure identity, which changes every keystroke -- tore the button down and
  rebuilt it on every character. Fixed with a ref; quantified before/after with an
  instrumented stub (14 keystrokes: 14 show+hide calls -> 1 show, 0 hide).

- **Dark-theme legibility pass (2026-08-27).** Client feedback ("too black on iPhone").
  Fixed a latent bug (a nested `@theme` in an `@supports not` block that Tailwind hoists,
  so the flat fallback palette had been overriding the real ramp on every device -- also
  why the project progress-bar track was invisible on iOS dark). Dark greys are now fixed
  white-alpha overlays, borders on every card/row/sheet/segmented track, segmented active
  state inverts. Shipped to prod after an on-device check.

- **Languages: Russian & Ukrainian (2026-08-28).** Client request. Auto from the Telegram
  `language_code` with a manual override in Settings (new `users.locale` column, NULL =
  auto). `Intl.PluralRules` for the ru/uk 3-form plural. **Part 1:** the whole bot
  (`src/i18n/bot.ts`), per-language `/setMyCommands`, and -- covering the "quick
  description for new users" idea -- per-language `setMyDescription` /
  `setMyShortDescription` plus a fuller first-run `/start`. **Part 2:** the whole Mini App
  UI (`web/src/i18n/`, ~130 strings), a language picker in Settings, locale-aware
  relative times. Bundle +6 KB gzip. Translations are first-pass -- want a native
  proofread from Andrii. Descriptions need `setup-telegram.ts` re-run against prod + dev
  to publish.

---

## 4. Wave 4 — Reliability & operations

Unglamorous, but this is what keeps a personal tool alive for years.

### 4.1 Automated backups ⭐ ✅ *shipped 2026-08-27*

Right now backups depend on you remembering a weekly command. Add a **weekly cron** that
runs `d1 export` and pushes it somewhere durable (R2 has a free tier, or email it to
yourself). An export you never take is not a backup.
**Effort:** ~3 h. Highest-value item in this section -- more so now than when this was
written: data is encrypted, so a backup that's actually taken regularly is the only
thing standing between "fine" and "gone," alongside the key backup already done
(see README's Data protection section).

**Shipped**, and it came in on estimate. What was actually built:

- A second cron (`0 4 * * 1`, Mon 04:00 UTC) beside the existing `*/15`; `scheduled()`
  routes on `controller.cron`. New code is `src/cron/backup.ts`, covered by
  `test/backup.test.ts` (export/poll/store, not-configured no-op, token-rejected alert,
  retention pruning).
- The Worker can't run the `wrangler` CLI, so it drives the **D1 REST export API**
  (poll until `status: complete`), downloads the signed URL, and streams the dump into
  an **R2 bucket** (`planner-backups`) keyed by date.
- **Retention:** prune past 90 days, always keep the 8 most recent. Age comes from the
  date in the object key, not R2 metadata, so a re-copied file can't escape it.
- On any failure it logs *and* sends a Telegram message to `OWNER_TELEGRAM_ID` — a first
  slice of 4.2.
- The dump is still ciphertext; it's only useful with `ENCRYPTION_KEY`. Same caveat as
  every backup of this app.
- One-time setup (bucket + `CF_API_TOKEN` secret) is in the README runbook. Not yet
  deployed — needs those two steps run against production first.

### 4.2 Error visibility

Errors currently land in Worker logs that nobody reads. A cheap fix: on an unhandled
error, have the bot send *you* a short message. You'd know about breakage before you
notice it as weird behavior.
**Effort:** ~2 h.

### 4.3 A staging habit

Both environments exist but development has been going straight to production. Adopt:
deploy to `--env dev`, check on your phone via @lilplanner_dev_bot, then promote.
**Effort:** free — it's a habit, not code.

### 4.4 Hardening (as usage grows)

- **Rate limiter is per-isolate in memory** — fine for one user, ineffective across
  many. Move to Durable Objects or KV if the bot ever goes public.
- **The digest cron scans every user every 15 minutes** — add an index on
  `(reminders_enabled, reminder_hour)` before this ever matters.
- **Add an inbox pagination UI** — lists currently fetch `limit=200` with no "load more."
  Fine for months; not forever.
- **CI** — run `npm test` on every push (GitHub Actions, free). Cheap insurance now that
  there are 55 tests worth protecting.

---

## 5. Deliberately *not* recommended

Saying no is part of a plan:

- **Rewriting the stack.** It's fast, free, and tested. Nothing here needs a framework change.
- **A state management library.** TanStack Query is genuinely enough; adding Redux/Zustand
  would be pure ceremony.
- **AI features.** Explicitly out of scope in the spec, and "AI-categorize my inbox" adds
  latency and unpredictability to the one flow that must be instant.
- **A web version outside Telegram.** Doubles the auth surface for a second front door
  you asked not to have.
- **Drag-and-drop kanban.** The spec flagged it as stretch. It's a lot of fiddly work for
  a reordering need that a priority field mostly covers already.

---

## 6. Suggested sequence

**Sprint 1 — "make it feel instant" (1–2 days).** Wave 1 items 1.1, 1.2, 1.3, 1.4.
Four changes, no new features, and the app will feel like a different product.

**Sprint 2 — "give me a home screen" (~1 day). ✅ Done 2026-08-26.** §3.0, the
personalized dashboard. Moved ahead of the design and safety sprints because it's the one
item on this whole roadmap backed by an actual person hitting actual friction, not my own
speculation — that signal outranks everything else here.

**Sprint 3 — "make it look designed" (2–3 days). ✅ Largely done 2026-08-26** — grayscale
palette, inline SVG icon set and the settings screen all shipped. Remaining from this
sprint: the custom date picker (§2.2). Icons (2.1), date picker (2.2),
dark-theme contrast (2.3), plus the settings screen (Tier 1) so the app is
self-sufficient.

**Sprint 4 — "make it safe and quick to capture" (2–3 days). ← in progress.** Automated
backups (4.1) ✅ shipped 2026-08-27 (deploy still needs its one-time bucket + token
setup). Remaining: Undo (Tier 1), natural-language dates (Tier 1), and the rest of error
alerts (4.2) — the backup job's failure-notify is a first slice of it.

**Then: live with it for a few weeks.** After that, what to build next won't be a
guess — the friction you actually hit will name the feature. Areas, subtasks, and
recurring tasks are all queued up and additive whenever you want them.

---

## 7. Reality check

The most valuable thing in this document isn't any single feature — it's this:
**the app already does what you asked for, and it works.** Everything above is
optional. The failure mode for a personal tool isn't missing features, it's building
so many that the tool stops being used. Sprint 1, Sprint 2, and Sprint 3 are the parts
I'd call unambiguously worth doing — the data proved Sprint 1, real users' friction
proved Sprint 2, and the client's own request proved Sprint 3. Everything after should
be pulled by more of that same kind of evidence, not pushed by a roadmap. Backups
(§4.1) were the one exception worth doing without waiting for evidence — you don't get
a friction signal for a backup you needed until it's too late to matter — and they're
now done.

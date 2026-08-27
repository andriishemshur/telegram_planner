# Mini App UX & Design Reference

The as-built design of the Planner Mini App (v1.0.0), written as the starting point for
a future design update. Everything here reflects the actual code; each section names the
files to touch. Read together with §7 of [telegram-planner-spec.md](telegram-planner-spec.md),
which fixes the *behavior* — the visual layer on top of it is fully changeable.

---

## 1. Design principles (current)

1. **Native to Telegram, not a website in a WebView.** Colors come from the user's
   Telegram theme; dialogs, haptics, and the primary action button are Telegram's own.
   The app should feel like a built-in Telegram screen.
2. **One hand, two seconds.** Primary actions (complete a task, retag an item, convert)
   are single taps in the thumb zone. Forms open as bottom sheets, not separate pages.
3. **Optimistic everything.** The UI never waits for the network on mutations — it
   updates instantly, rolls back with a toast if the server disagrees.
4. **Quiet chrome.** No headers except where needed, generous whitespace. The content
   (task titles) is the interface.
5. **Grayscale, with hierarchy carried by tone.** No hue anywhere. Urgency, priority and
   state are expressed through contrast, fill and weight instead — which also means the
   whole UI stays legible for colour-blind users and in both Telegram themes.

---

## 2. Design tokens

Defined in [web/src/styles.css](web/src/styles.css) via Tailwind v4's `@theme` block.
Every color in the app maps to a Telegram theme variable with a light-mode fallback for
the dev harness. **A redesign should keep this indirection** — it's what makes light and
dark themes free.

| Token | Derivation | Used for |
|---|---|---|
| `bg` | `--tg-theme-bg-color` | Page background ("paper") |
| `fg` | `--tg-theme-text-color` | Primary text, and the **accent** ("ink") |
| `ink-2` | 72% fg → bg | Secondary text, icon fills, links |
| `hint` | 45% fg → bg | Tertiary text, placeholders, inactive tabs |
| `ink-4` | 26% fg → bg | Medium priority dot, decorative marks |
| `line` | 12% fg → bg (`26%` white overlay under a dark theme) | Borders, dividers, rules — now on every card, row, sheet and the segmented track |
| `surface` | 6% fg → bg (`13%` white overlay under a dark theme) | Inputs, chips, skeletons, secondary buttons, progress track |
| `card` | = `bg` | Cards and sheets — kept equal to `bg`; structure comes from the `line` hairline, not a fill, so an open sheet never shows the list through a translucent panel |
| `accent` / `accent-fg` | = `fg` / `bg` | Primary buttons — ink on paper, inverted |
| `urgent` | = `fg` | Reserved single "shout" token (see below) |

The ramp is mixed with `color-mix(in oklab, …)` from the user's *own* Telegram
background and text colours rather than being fixed hex values. That's what makes it
invert correctly in dark themes while still feeling native — the app borrows Telegram's
paper and ink, then builds its own greys between them. A `@supports not` block supplies
flat `--tg-theme-*` fallbacks for any WebView without `color-mix` — it must be a plain
`:root` rule, because Tailwind hoists a nested `@theme` out of its `@supports` wrapper
and the "fallback" then overrides the real ramp on every device (this was a latent bug
until the 2026-08-27 dark-theme pass).

**Dark themes get a wider ramp.** `initTelegram()` writes `data-theme` from
`tg.colorScheme`; under `:root[data-theme='dark']`, `line`/`surface` become fixed white
overlays (`rgb(255 255 255 / …)`, not `color-mix` — robust on any WebView) at roughly
double the light-theme weight. Telegram's dark themes are frequently near-pure-black and
several send `secondary_bg_color == bg_color`, so the old ramp made rules and the
progress-bar track vanish. Structure is carried by the `line` hairline on every card /
row / sheet / segmented track, not by lifting `card`. Light themes are unchanged.

**Reintroducing colour**, if overdue ever needs to genuinely shout: change
`--color-urgent` in [web/src/styles.css](web/src/styles.css) to a red and apply it in
`DueChip`. Nothing else in the app hardcodes a colour, so that is the only edit.

### How state reads without colour

| Signal | Grayscale treatment |
|---|---|
| Overdue | Date chip **inverts** to solid ink-on-paper — maximum contrast is the loudest available signal |
| Due today | Neutral `surface` chip |
| Priority high / medium / low | Solid ink dot / mid-grey dot / hollow ring — fill and tone, not hue |
| Task done | Checkbox fills solid ink with an inverted tick |
| Quick win | Small filled bolt glyph on `surface` |
| Project status | Active inverts to ink; paused/done/archived recede into `surface`, done also struck through |
| Destructive actions | Outlined rather than filled, relying on the confirm dialog rather than red |

### Icons

[web/src/components/Icon.tsx](web/src/components/Icon.tsx) — a small inline stroked set
(home, inbox, check, folder, settings, bolt, chevron, flame, alert), drawn in
`currentColor` at 24×24. Inline so there is no network cost and nothing external to
theme. **Emoji were removed throughout**: they cannot be tinted, so they fought the
grayscale palette, and they rendered differently on every OS.

### Type scale (implicit, worth formalizing in a redesign)

| Size | Usage |
|---|---|
| `text-lg` (18px) semibold | Screen titles (Projects, project detail) |
| 15px (`text-[15px]`) | Row/card titles, input text |
| `text-sm` (14px) | Buttons, body copy, empty states |
| 13px | Card body previews, segmented labels |
| 11–12px | Chips, badges, group headers (uppercase tracking-wide), tab labels |

Font: system stack (`-apple-system, system-ui, …`) — matches Telegram. No custom font
is loaded; if a redesign adds one, it must be self-hosted or system (WebView + offline).

### Shape & spacing

- Radii: `rounded-lg` (inputs, small buttons) → `rounded-xl` (cards, primary buttons) →
  `rounded-2xl` (sheet top corners) → `rounded-full` (checkbox, progress, badges).
- Screen padding: `p-4` (16px). List rows: `px-4 py-3` with a 1px `border-surface`
  divider. Cards: `p-3`, gap-2 stacks.
- Motion: three keyframe animations only — `shimmer` (skeleton pulse), `sheet-in`
  (220ms slide-up), `toast-in` (180ms rise). No route transitions.
- Section headings are typographic: 12px uppercase, letter-spaced, `TITLE · count`.

---

## 3. Layout skeleton

[web/src/App.tsx](web/src/App.tsx), [web/src/styles.css](web/src/styles.css)

```
#root                     height: var(--tg-viewport-stable-height, 100%)
└── flex column
    ├── <main> flex-1, min-h-0        ← the active tab, scrolls internally
    └── <TabBar> shrink-0             ← fixed bottom, padding-bottom: safe-area inset
```

- The stable-height variable stops the layout jumping while Telegram expands the app or
  the keyboard animates.
- Each tab is itself `flex h-full flex-col`: a non-scrolling control strip on top
  (search/filters/actions), then a `flex-1 overflow-y-auto` list. **Only the list
  scrolls** — controls and tab bar stay put.
- `overscroll-behavior-y: none` + Telegram's `disableVerticalSwipes()` prevent
  scroll-to-close. Do not remove either.

---

## 4. Navigation model

- `HashRouter`, six routes: `/home`, `/inbox`, `/tasks`, `/projects`, `/projects/:id`,
  `/settings`.
  Everything else (create/edit/convert) is a **sheet on local state**, not a route.
- Bottom tab bar: 4 tabs, inline SVG icons, 11px labels; active = `fg` + semibold,
  inactive = `hint`. Settings is reached from the Home header, not a fifth tab. Inbox tab carries a red count badge (`counts.inboxNew` from
  `/api/me`, 99+ cap). `/` and any unknown route redirect to `/home`.
- Telegram **BackButton**: shown on project detail (→ back to `/projects`) and while
  any sheet is open (→ closes the sheet). Hidden on tab roots. Managed by
  `useBackButton` in [web/src/lib/telegram.ts](web/src/lib/telegram.ts).
- Sheets also have an in-header "Close" and a tappable backdrop.

---

## 5. Screens

### 5.0 Home — [web/src/features/home/HomeTab.tsx](web/src/features/home/HomeTab.tsx)

The landing screen, fed by a single `/api/home` call (one round trip, sections
de-duplicated and "today" resolved server-side in the user's timezone).

- **Header:** time-of-day greeting, streak chip, `+ Today` quick-add and a settings
  button, over a one-line summary ("1 overdue · 1 due today · 2 undated").
- **Sections** render in the user's saved order (see §5.5), defaulting to Overdue,
  Due today, Quick wins, High priority, No date, Active projects, Inbox nudge. Overdue's
  heading is full-strength `fg`; the rest are `hint`. **Empty sections render nothing**,
  whether or not they're enabled.
- Rows are the shared `TaskRow`, so completion and edit behave identically to the
  Tasks tab; tapping a row opens `TaskSheet` inline.
- **Inbox nudge:** a full-width `surface` button ("3 new in your inbox ›") below the
  sections, shown only when the count is non-zero.
- **Empty state** replaces all sections with a 🌤 and one line of copy.
- **`+ Today` quick-add:** an accent button in the header, always present (independent
  of whether any section has content, so it works from the empty state too). Opens the
  shared `Sheet`/`Field` pattern with a single title input — deliberately not the full
  `TaskSheet` — and submits with `dueDate` set to the server-resolved `today` from the
  `/api/home` response, never recomputed client-side. Uses the plain (non-optimistic)
  `useCreateTask`, matching how every other tab's "+" button already creates records.

### 5.5 Settings — [web/src/features/settings/SettingsTab.tsx](web/src/features/settings/SettingsTab.tsx)

Reached from the gear in the Home header; Telegram BackButton returns to Home.

- **Home screen:** every section listed — enabled ones first in their saved order, then
  disabled ones. A checkbox toggles; ↑/↓ reorder (disabled at the ends). A `Reset` link
  appears only when the layout differs from the default. Saves optimistically on every
  interaction; there is no explicit save button.
- **Reminders:** daily-digest toggle and hour picker, with the user's timezone named
  underneath.
- Deliberately **toggle + reorder only** — no per-section configuration. Amazing Marvin
  is the cautionary tale: infinite configurability reads as overwhelming.

### 5.1 Inbox — [web/src/features/inbox/InboxTab.tsx](web/src/features/inbox/InboxTab.tsx)

- **Control strip:** New/Processed segmented toggle + `+ Add` accent button.
- **Card** (per item): title (15px medium) · relative time ("now", "5m", "3h", "2d",
  then a date) top-right in hint · optional 2-line clamped body preview · action row.
- **Action row (New view):** type chip (📝/💡/✅ — tapping *cycles* note→idea→task),
  `→ Task` and `→ Project` convert buttons (accent at 10% bg), spacer, 🗑 delete
  (confirm dialog).
- **Processed view:** cards become read-only with a one-line provenance label
  ("✅ became a task" / "📁 became a project").
- **Convert → Task** opens the shared TaskSheet prefilled (title, body→notes).
  **Convert → Project** opens a small title+goal sheet, also prefilled.

### 5.2 Tasks — [web/src/features/tasks/TasksTab.tsx](web/src/features/tasks/TasksTab.tsx)

- **Control strip:** search input + `+ Task` button; due segmented filter
  (All/Today/Overdue/Week); project `<select>` (only rendered when projects exist).
- **Groups** in fixed order: To do, In progress, Blocked, Done — header is
  `UPPERCASE · count` in 12px hint. Done is **collapsed by default** (▸/▾ toggle).
  Empty groups are hidden entirely.
- **Row** — [TaskRow.tsx](web/src/features/tasks/TaskRow.tsx): round checkbox (fills
  `ok` green with ✓ when done) · title (strikethrough + hint when done) · meta line
  with priority dot (red/yellow/gray), due chip, project chip. Checkbox = optimistic
  complete; row body = edit sheet.
- **Due chip:** overdue = `⚠ date` on danger/15; today = "Today"; else the date.
- Editing opens TaskSheet with a status segmented row added; a floating
  "🗑 Delete task" pill appears above the tab bar while the edit sheet is open.

### 5.3 Projects — [web/src/features/projects/ProjectsTab.tsx](web/src/features/projects/ProjectsTab.tsx)

- Header row: "Projects" title + `+ Project`.
- **Card:** title + status badge (Active green / Paused yellow / Done accent /
  Archived gray, all at 15% bg) · 2-line goal preview · progress bar (surface track,
  accent fill) with `n/m tasks done` label.
- Whole card navigates to detail.

### 5.4 Project detail — [web/src/features/projects/ProjectDetail.tsx](web/src/features/projects/ProjectDetail.tsx)

- Header: `‹ Projects` link (plus Telegram BackButton), title, Edit button, goal line.
- Task list: `open first, done after`, same TaskRow, with `Tasks · n/m done` header and
  `+ Task` that opens TaskSheet with the project **locked** (no project select).
- Edit sheet: title/goal/status + a full-width soft-danger "Delete project" button
  (confirm copy explains tasks are kept and detached).

---

## 6. Component inventory

| Component | File | Notes |
|---|---|---|
| `Sheet` | [web/src/components/Sheet.tsx](web/src/components/Sheet.tsx) | Bottom sheet: backdrop, rounded top, max-h 88%, internal scroll, safe-area padding. Primary action rides Telegram **MainButton** (with `showProgress` while busy); renders an in-sheet accent button only when MainButton is unavailable (dev harness). |
| `Field` + `inputClass` | same | Label-above-input pattern; inputs are borderless `surface` blocks, 15px text. |
| `Segmented` | [web/src/components/Chips.tsx](web/src/components/Chips.tsx) | iOS-style: `surface` track, active option = `card` bg + shadow. Scrolls horizontally if cramped. |
| `DueChip`, `priorityDot`, `relativeTime` | same | Task metadata atoms. A ⚡ badge (accent, 15% bg) sits between the priority dot and due chip on quick tasks. |
| `ListSkeleton` / `EmptyState` / `ErrorState` | [web/src/components/States.tsx](web/src/components/States.tsx) | Skeleton = pulsing surface blocks (never a spinner). Empty = emoji + one useful line. Error = emoji + Retry button. |
| `ToastHost` / `toast()` | [web/src/components/Toast.tsx](web/src/components/Toast.tsx) | Bottom-centered dark pills, 3s, used only for mutation failures. |
| `TabBar` | [web/src/App.tsx](web/src/App.tsx) | Includes the inbox badge. |
| `TaskSheet` | [web/src/features/tasks/TaskSheet.tsx](web/src/features/tasks/TaskSheet.tsx) | The one shared form: title, notes, (status), priority, **⚡ Quick win toggle**, due date (native `<input type=date>`), project select. Reused by create, edit, and convert. The quick toggle is a full-width tappable row (accent tint + filled check when on), not a Segmented — it's binary and deserves more weight than a chip. |
| Full-screen notices | [web/src/App.tsx](web/src/App.tsx) | `NotInTelegram` (opened in a plain browser) and `SessionExpired` (401 → "close and reopen"). |

---

## 7. Interaction & feedback patterns

- **Optimistic mutations** ([web/src/api/hooks.ts](web/src/api/hooks.ts)): every list
  edit patches the TanStack Query cache immediately; on error the snapshot is restored,
  an error haptic fires, and a toast explains. On settle, affected queries re-sync.
- **Haptics** ([web/src/lib/telegram.ts](web/src/lib/telegram.ts)): light impact on tab
  switch and every optimistic mutation; success notification on create/convert; error
  notification on failure. Keep this mapping — it's the "feels native" glue.
- **Destructive actions** always go through `confirmDialog` → Telegram's `showConfirm`
  (never `window.confirm` inside Telegram, which can hang the WebView).
- **Submission**: MainButton disabled until the title is non-empty; `showProgress`
  while the request runs; sheet closes on success.
- **Every list** has exactly four states: skeleton → content | empty | error+Retry.
  No raw error strings ever reach the screen (spec §7.4 — a redesign must preserve
  all four states per list).

---

## 8. Telegram platform constraints (must survive any redesign)

From spec §7.1 — these are behaviors, not aesthetics; breaking any is a defect:

- `ready()` + `expand()` on boot; `disableVerticalSwipes()` (scroll must not close the app).
- BackButton on detail views/sheets, hidden on tab roots.
- MainButton as the primary action in sheets, with progress during submit.
- HapticFeedback on complete/save; `showConfirm` for destructive actions.
- `viewportStableHeight` + safe-area insets (tab bar above the iPhone home indicator).
- `setHeaderColor`/`setBackgroundColor` synced to theme, re-applied on `themeChanged`
  (see `initTelegram()`); **no hardcoded colors** outside the semantic trio.
- Everything must look right in Telegram light *and* dark. Test both — dark can be
  simulated in the dev harness by setting the `--tg-theme-*` variables (see §10).

Also: 401 from the API means the session expired — show the reopen notice, never retry.

---

## 9. Known rough edges — candidates for the design update

Honest list, roughly ordered by user-visible impact:

1. **Emoji as iconography** (tab bar, buttons, empty states). Ships fast, renders
   differently per OS, limited weight/color control. An inline SVG icon set (stroked,
   using `currentColor`) would sharpen the whole app at little cost.
2. **Type-chip cycling is undiscoverable.** Tapping 📝 Note to cycle note→idea→task is
   not self-evident. Options: a small action sheet, or three chips like the bot's row.
3. **Delete placement in the task edit flow** — the floating pill above the tab bar
   (TasksTab edit) works but is visually detached; the project edit sheet's in-sheet
   delete button is the better pattern. Unify on the latter.
4. ~~**Segmented active state in dark theme** has low contrast~~ — *fixed 2026-08-27.*
   The active option now inverts to ink-on-paper (`bg-accent`), matching the Quick-win
   toggle and MainButton, and the track carries a hairline border. Unambiguous in every
   theme.
5. **Native `<input type="date">`** styling varies by platform and looks foreign in
   dark mode. A custom date sheet (Today / Tomorrow / This weekend / Next week /
   calendar) would also speed up the common cases.
6. **No screen transitions** — tab and detail switches are hard cuts. Sheet and toast
   are animated; a subtle cross-fade or slide for detail navigation would help. Respect
   `prefers-reduced-motion` if added.
7. **Search is always visible** on Tasks even when rarely used — could collapse to an
   icon to give the list more room.
8. **Done-task rows in project detail** aren't visually separated (just sorted last);
   a collapsed "Done · n" section like TasksTab would be consistent.
9. **Empty states** are text-only with a single emoji; the inbox one could show a
   mini "how to capture" hint (bot screenshot/illustration) for first-run.
10. **No pull-to-refresh**; data refetches on mutation and mount only. TanStack Query
    makes adding it cheap if staleness is ever noticed.
11. **Toast is failure-only** — success is communicated by the UI changing + haptic.
    That's deliberate (quiet chrome), but worth revisiting for convert ("Task created —
    View?") as a shortcut to the result.

---

## 10. Working on design changes

- All styling is Tailwind utility classes in the components + the token block in
  [web/src/styles.css](web/src/styles.css). No CSS-in-JS, no component library —
  restyling is grep-and-edit.
- **Preview without a phone:** start both dev servers (`npm run dev` and
  `npm run dev --workspace web`) and open `http://localhost:5173/dev.html` — a full
  working app against local data (see DECISIONS.md if its signed initData expires).
  Simulate dark mode by setting `--tg-theme-*` variables on `document.documentElement`.
- **Verify on the phone via the dev bot** (@lilplanner_dev_bot):
  `npm run build:web && npx wrangler deploy --env dev` — your real bot stays untouched.
- The behavioral spec (§7) and the constraint list (§8 above) are the guardrails;
  within them, every pixel is negotiable.

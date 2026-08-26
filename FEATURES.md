# Features & How It Works

A complete guide to what the Telegram Planner does. For the visual/UX layer see
[DESIGN.md](DESIGN.md); for the technical spec see
[telegram-planner-spec.md](telegram-planner-spec.md).

---

## 1. What it is

A personal planner that lives entirely inside Telegram — no separate app to install, no
website to visit. It has two halves that share one database:

- **The bot** (@lilplanner_bot) — for capturing thoughts in two seconds, from wherever
  you are in Telegram.
- **The Mini App** (opened via the 📋 menu button) — a proper four-tab interface for
  organizing everything you've captured.

Three kinds of thing live in it: **Inbox items** (unsorted capture), **Tasks**
(something to do, with status/priority/due date), and **Projects** (a goal that groups
related tasks). The app opens on a **Home** screen that answers "what should I do right
now" without you having to filter anything yourself.

Everything is private to you — every record is tied to your Telegram account, and a
second person using the same bot gets a completely separate, empty planner. Task and
note content is also encrypted at rest, so a leaked backup or raw database access
shows unreadable ciphertext, not your tasks. (This protects against outside leaks, not
against the app's own operator — see README's "Data protection" section for the
honest, full explanation.)

---

## 2. The bot

### 2.1 Capturing a thought

Send the bot **any plain text message** — a sentence, a paragraph, a forwarded message —
and it's saved to your Inbox instantly. You get a confirmation with quick actions:

```
✅ Saved to Inbox
[📝 Note ✓] [💡 Idea] [✅ Task]
[🗑 Delete]           [📋 Open Planner]
```

- **First line becomes the title**, everything after becomes the body/notes — so you
  can paste a whole paragraph and nothing is lost.
- Tap **Note / Idea / Task** to tag what kind of thing it is (the ✓ moves to show the
  current tag). This is just a label at this point — it does **not** create an actual
  task. Turning it into a real task/project happens deliberately in the Mini App.
- Tap **🗑 Delete** to remove it right from the chat.
- Tap **📋 Open Planner** to jump straight into the Mini App.

### 2.2 What happens with things that aren't plain text

| You send | What happens |
|---|---|
| A photo/video/voice message **with a caption** | The caption is saved as an inbox item; the bot tells you the file itself wasn't kept (text-only for now) |
| A photo/video/voice message **without** a caption | "I can only handle text right now" — nothing is silently dropped |
| A sticker, poll, location, or contact card | Same polite decline |
| A forwarded text message | Captured exactly like a normal message |
| A very long message (4000+ characters) | Captured in full — title is the first 500 characters, the rest becomes the body (capped at 10,000 characters with a "…(truncated)" marker) |
| A blank or whitespace-only message | Silently ignored, nothing saved |
| An edited message | Ignored — edits after the fact don't retroactively change your inbox |
| Anything sent in a group chat | Ignored entirely — this bot only works in your private chat with it |

### 2.3 Commands

| Command | What it does |
|---|---|
| `/start` | Greets you and shows the **Open Planner** button. First time only, adds a one-line hint about how capture works. |
| `/app` | Just the Open Planner button, quickly. |
| `/inbox` | Shows how many new items you have and previews the 5 most recent. |
| `/today` | Lists everything overdue or due today (grouped, capped at 15), in your local time. |
| `/settings` | Shows your current timezone and reminder hour (changed inside the app, not here). |
| `/help` | A short reminder of what the bot can do. |

All of these also appear in Telegram's own command menu (tap the `/` icon next to the
message box).

### 2.4 The daily digest

If you have anything overdue or due today, the bot messages you **once a day**, at the
hour you've set (default 09:00, your timezone). If nothing is due, it stays silent —
a daily "you have 0 tasks" message is exactly how people mute a bot, so it never sends
one. You'll never get two digests in one day, even if something goes wrong and the
system retries.

---

## 3. The Mini App

Opened via the menu button next to the message box, or any "Open Planner" button the
bot shows you. Four tabs along the bottom.

### 3.1 Home tab — your dashboard

The landing screen. Instead of a flat list you have to filter, it shows only what
actually wants your attention right now, in priority order:

- **🔴 Overdue** — anything past its due date, worst first.
- **📅 Due today** — what you committed to for today.
- **⚡ Quick wins — 10–15 min** — tasks you've flagged as small, for when you have a
  spare moment but not a spare hour. Up to 5 suggestions.
- **📥 A one-line inbox nudge** — "3 new in your inbox", tap to jump straight there.

**+ Today**, top right of the screen, always available: a one-field quick-add for
anything you need to do today. Type a title, tap Add — no priority, notes, or project
to fill in first (you can add those later by opening the task). It lands straight in
the Due today section.

Details worth knowing:

- **A task never appears twice.** Something both overdue *and* quick shows up only under
  Overdue — Quick wins is for surfacing work you'd otherwise forget, not repeating what
  you've already seen.
- **Empty sections disappear entirely.** A day with nothing overdue doesn't show an
  empty "Overdue" heading.
- **When there's genuinely nothing**, you get a "Nothing needs you right now" screen
  rather than a wall of empty headers.
- Completed tasks vanish from Home immediately, and you can tap any row to edit it in
  place without leaving the screen.
- The greeting adapts to the time of day.

**Marking something as a quick win:** open any task and flip the **⚡ Quick win** toggle
("Doable in 10–15 minutes"). It's deliberately a yes/no switch rather than a minutes
estimate — guessing exact durations is its own kind of friction. Quick tasks show a ⚡
badge everywhere they appear.

### 3.2 Customising Home

Tap the gear in the Home header → **Settings**.

- **Show or hide any section** with its checkbox — switch off Quick wins, or High
  priority, or anything else you don't use.
- **Reorder** with the ↑/↓ buttons: put whatever you check first at the top.
- **Reset** returns to the default order (the link only appears once you've changed
  something).
- Changes save instantly — there's no save button — and apply to Home immediately.

Empty sections stay hidden whether or not they're switched on, so enabling everything
doesn't clutter a quiet day.

The same screen holds your **daily digest** toggle and the hour it arrives.

### 3.3 Inbox tab

Everything you've captured that hasn't been sorted yet.

- **New / Processed toggle** — switch between what's still waiting and what you've
  already turned into a task or project (kept for reference, never deleted).
- **+ Add** — add something directly from inside the app, without going through the bot.
- Each card shows the title, a preview of any extra text, and how long ago it landed.
- **Retag** the type by tapping the chip (cycles Note → Idea → Task).
- **→ Task** — opens a form pre-filled with the item's title and notes; you can adjust
  the title, add notes, set a priority, pick a due date, and assign it to a project,
  then create the task. The inbox item is marked "processed" and linked to the new
  task — it's never deleted, so you always have a record of where a task came from.
- **→ Project** — same idea: pre-fills a title and goal, creates a new project, links
  the inbox item to it.
- **🗑 Delete** — removes the item (with a confirmation, since it can't be undone from
  the app).

Converting an item is a one-way trip — if you try to convert an already-processed item
again, the app tells you it's already been converted and shows you what it became.

### 3.4 Tasks tab

Everything you've committed to doing.

- **Search** — filter by title or notes as you type.
- **+ Task** — add a task directly, without going through the Inbox first.
- **Filter by due date**: All / Today / Overdue / This week.
- **Filter by project** (only shown once you have projects).
- Tasks are grouped by status — **To do, In progress, Blocked, Done** — with Done
  collapsed by default so finished work doesn't clutter the list. Empty groups don't
  show at all.
- **Tap the checkbox** to mark a task done — it moves to the Done group immediately,
  no waiting. Tap it again to reopen the task.
- **Tap the row** to open the full edit sheet: change the title, notes, status,
  priority, due date, or which project it belongs to. Delete it from here too.
- Each row shows a priority dot (🔴 high / 🟡 medium / ⚪ low), the due date (turns red
  and gets a ⚠ if it's overdue), and which project it's under, if any.
- The default sort is **soonest due date first** (tasks with no due date sort last),
  then by priority, so what needs attention floats to the top.

**What "done" means:** marking a task done timestamps exactly when you did it. If you
reopen it later, that timestamp clears — so the record only ever reflects the current
state, never a stale "done" from a task you un-did.

### 3.5 Projects tab

A project is a goal that groups related tasks — "Plan the move," "Redo the kitchen,"
"Launch the side project."

- **+ Project** — set a title and an optional goal (what "done" looks like).
- Each card shows a status badge (Active / Paused / Done / Archived), the goal, and a
  progress bar with an "n/m tasks done" count.
- **Tap a card** to open the project: see and edit its goal/status, and see every task
  under it. Add a task right there — it's automatically assigned to that project.
- **Delete a project** and its tasks are **kept, not deleted** — they just lose their
  project assignment and go back to being unassigned tasks. Losing your tasks because
  you tidied up a project would be unforgivable in a planner, so this is guaranteed.

### 3.7 Settings (legacy note)

Your timezone and daily reminder hour are stored per-account (default Europe/Prague,
09:00) and used to figure out what "today" and "overdue" mean, and when your digest
arrives. Currently set in the database directly (see the [README](README.md) runbook);
a settings screen in the app is a natural next addition.

---

## 4. How capture, tasks, and projects connect

```
  bot message  ──┐
                 ├──► Inbox item ──(convert)──► Task ──(optional)──► belongs to a Project
  + Add in app ──┘         │
                            └──(convert)──► Project
```

- An inbox item can become **either** a task or a project, once.
- A task can optionally belong to a project, and can be moved between projects (or
  detached entirely) at any time.
- Deleting anything is a soft delete — it disappears from your view immediately, but
  the record isn't destroyed. This is what makes an eventual "Archive / recently
  deleted" feature possible without redesigning anything.

---

## 5. What it deliberately does *not* do (yet)

To keep the app fast and simple, some things are intentionally out of scope for now —
the underlying data model was built so they can be added later without a rewrite
(see the "Areas" worked example in [README.md](README.md)):

- No AI, no automatic categorization or summarization.
- No file/photo storage (captions are saved; the files themselves are not).
- No sharing, collaboration, or multi-user projects — this is a personal planner.
- No web dashboard outside Telegram, no native apps.
- No recurring tasks, no drag-and-drop reordering (candidates for later).
- No Areas, Habits, Wishlist, Idea Bank, or Weekly Review yet — the database already
  has room for all of them.

---

## 6. Quick reference — every capability at a glance

| Capability | Where |
|---|---|
| See what needs doing right now | Home tab (opens by default) |
| See overdue / due-today work | Home tab, top two sections |
| Find a 10–15 minute task | Home tab → Quick wins |
| Flag a task as a quick win | Any task → ⚡ Quick win toggle |
| Add a task for today in one step | Home tab → + Today |
| Show/hide or reorder Home sections | Home → ⚙ Settings |
| Change reminder time, or turn it off | Home → ⚙ Settings |
| Capture a thought instantly | Bot: any text message |
| Capture a thought from the app | Inbox tab → + Add |
| Tag an inbox item's type | Bot inline buttons, or Inbox tab chip |
| Turn an inbox item into a task | Inbox tab → → Task |
| Turn an inbox item into a project | Inbox tab → → Project |
| Create a task directly | Tasks tab → + Task, or inside a project |
| Edit a task (title/notes/status/priority/due/project) | Tap any task row |
| Complete / reopen a task | Tap the checkbox |
| Delete a task | Task edit sheet |
| Search tasks | Tasks tab search box |
| Filter tasks by due date or project | Tasks tab filters |
| Create a project | Projects tab → + Project |
| Edit a project (title/goal/status) | Open the project → Edit |
| See project progress | Projects tab (progress bar), project detail |
| Delete a project (tasks kept) | Project detail → Edit → Delete |
| See what's due today / overdue | Bot `/today`, or Tasks tab filter |
| See new inbox items | Bot `/inbox`, or Inbox tab |
| Get a daily reminder | Automatic, once/day, only if something's due |
| Open the app | Bot menu button, or any "Open Planner" button |

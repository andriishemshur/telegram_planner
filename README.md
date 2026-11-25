# Telegram Planner

[![CI](https://github.com/andriishemshur/telegram_planner/actions/workflows/ci.yml/badge.svg)](https://github.com/andriishemshur/telegram_planner/actions/workflows/ci.yml)

A personal planner that lives entirely inside Telegram: message **@lilplanner_bot** to
capture a thought in two seconds, then open the Mini App (📋 button next to the message
box) to turn inbox items into tasks and projects.

- **Live app / API:** https://planner.telegram-planner.workers.dev
- **Production bot:** [@lilplanner_bot](https://t.me/lilplanner_bot)
- **Dev bot (safe to break):** [@lilplanner_dev_bot](https://t.me/lilplanner_dev_bot) → https://planner-dev.telegram-planner.workers.dev
- Full specification: [telegram-planner-spec.md](telegram-planner-spec.md) · Choices made along the way: [DECISIONS.md](DECISIONS.md)

Everything runs on Cloudflare's free tier (Workers + D1). There is no monthly bill.

---

## Runbook (no programming knowledge needed)

All commands are typed into the Terminal app, from this project folder:
`cd ~/Documents/telegram_planner`

Every command below needs this line once per Terminal window (it unlocks Cloudflare):

```
export CLOUDFLARE_API_TOKEN=$(cat ~/.config/telegram-planner/cf_token)
```

### Deploy a change

```
npm run deploy
```

That's it — builds the app and ships it. The bot and app update within seconds.

### "The bot stopped responding"

1. Check what Telegram thinks is wrong:
   ```
   curl -s "https://api.telegram.org/bot$(cat ~/.config/telegram-planner/bot_token_prod)/getWebhookInfo"
   ```
   Look for `last_error_message` in the output.
2. Watch live logs while you message the bot:
   ```
   npx wrangler tail
   ```
3. Nine times out of ten, redeploying fixes it:
   ```
   npm run deploy
   ```
4. If the webhook itself looks broken, re-run the wiring script:
   ```
   TELEGRAM_BOT_TOKEN=$(cat ~/.config/telegram-planner/bot_token_prod) \
   TELEGRAM_WEBHOOK_SECRET=$(cat ~/.config/telegram-planner/webhook_secret_prod) \
   APP_URL=https://planner.telegram-planner.workers.dev \
   npx tsx scripts/setup-telegram.ts
   ```

### Backups (automatic — nothing to remember)

Every **Monday at 04:00 UTC** the Worker exports the whole database and copies it
into the `planner-backups` R2 bucket, keyed by date
(`backups/<db-id>/2026-08-31T0400Z.sql`). Backups older than 90 days are pruned,
but the 8 most recent are always kept. If a run fails you get a Telegram message
(see `OWNER_TELEGRAM_ID` below).

The dump contains task/note content **as ciphertext** — it is only useful next to
the encryption key (see **Data protection** below). Keep backing that key up too.

**One-time setup** — *not done yet.* The code is deployed but dormant until these
steps run (R2 needs enabling on the account, which asks for a card even on the
free tier):

```
# 1. Enable R2: dash.cloudflare.com → R2 → "Purchase R2" (free tier, card required)

# 2. Create the bucket
npx wrangler r2 bucket create planner-backups

# 3. Re-add the binding in wrangler.jsonc (it's commented out so prod can
#    deploy without R2):
#      "r2_buckets": [{ "binding": "BACKUPS", "bucket_name": "planner-backups" }],

# 4. An API token the Worker uses to call the export API — needs "D1: Edit"
#    on this account. Create at dash.cloudflare.com → My Profile → API Tokens,
#    then:
npx wrangler secret put CF_API_TOKEN

# 5. (optional) where failure alerts go — your own Telegram numeric id
npx wrangler secret put OWNER_TELEGRAM_ID

npm run deploy
```

`CF_ACCOUNT_ID` and `D1_DATABASE_ID` are already in `wrangler.jsonc` (they're not
secret). Trigger a run by hand to check it works:

```
npx wrangler deploy   # if not already deployed
# then, from the dash: Workers → planner → Settings → Triggers → run the
# "0 4 * * 1" cron; or just wait for Monday and check the bucket:
npx wrangler r2 object get planner-backups/backups/ --local=false 2>/dev/null || \
  npx wrangler r2 bucket list
```

**Download the newest backup:**

```
KEY=$(npx wrangler r2 object list planner-backups --prefix backups/ | tail -1)
npx wrangler r2 object get "planner-backups/$KEY" --file restore.sql
```

**Restore onto a fresh database:**
`npx wrangler d1 execute planner-db-eu --remote --file restore.sql`
(if the import hits a foreign-key error, reorder the INSERTs by dependency —
users → projects → tasks → inbox_items → processed_updates — see the note in
`DECISIONS.md`).

You can still take an ad-hoc local copy any time:
`npx wrangler d1 export planner-db-eu --remote --output backup-$(date +%F).sql`

### Data protection

Task, inbox and project **content** (titles, notes, goals) is encrypted at rest with
AES-256-GCM — even someone with a raw copy of the database (a leaked backup, direct SQL
access) sees ciphertext, not your tasks. Dates, status, and priority stay unencrypted
so the app can filter and sort by them.

**What this does not do:** it doesn't hide your data from whoever operates this Worker
and holds the encryption key — that's a property of who controls the secret, not
something encryption changes while the app still needs to read your tasks to run the
daily digest, search, and the Home dashboard. Real end-to-end encryption (where even
the operator can never read anything) was considered and ruled out — Telegram's own
Bot API already sees your messages before they reach this app, and true E2E would also
break search, the digest, and Home entirely. This tradeoff is explained in full in
`DECISIONS.md`.

**The encryption key is as important as the data itself — back it up.** It lives at
`~/.config/telegram-planner/encryption_key_prod` and as the `ENCRYPTION_KEY` secret on
the Worker. There is no third copy and no recovery: **if the key is lost, all task and
note content is lost permanently** — the app keeps running, but shows
"Could not decrypt this content" wherever a title used to be. Copy that key file
somewhere durable (a password manager, an encrypted note) the same day you read this.

**Rotating the key** (only if it may have leaked): this requires decrypting everything
with the old key and re-encrypting with a new one — a real migration, not a config
change. Ask for help before attempting it; done carelessly it can destroy data exactly
like losing the key would.

### If the bot token ever leaks

1. In Telegram, open **@BotFather** → `/revoke` → pick @lilplanner_bot → copy the new token.
2. Save it locally and update the deployed secret:
   ```
   printf '%s' 'PASTE_NEW_TOKEN_HERE' > ~/.config/telegram-planner/bot_token_prod
   cat ~/.config/telegram-planner/bot_token_prod | npx wrangler secret put BOT_TOKEN
   ```
3. Re-run the wiring script (step 4 above). Done — the old token is dead.

### One-time BotFather settings (already done, but if ever recreating the bot)

- `/setprivacy` → @lilplanner_bot → **Enable** (bot can't read group chats)
- The menu button and command list are set automatically by `scripts/setup-telegram.ts`

---

## Development

Requires Node 22+ (installed at `~/.local/node`). Two environments, two bots, two
databases — dev never touches your real data:

```
npm install                # once
npm run dev                # local API+bot on http://localhost:8787
npm test                   # 100+ tests: auth, tenancy, bot, dates, reminders, encryption
npm run deploy             # deploy PRODUCTION
npx wrangler deploy --env dev    # deploy the dev worker
```

To try the Mini App in a plain browser (no phone needed): start `npm run dev` and
`npm run dev --workspace web`, then open http://localhost:5173/dev.html.

Database changes: edit `src/db/schema.ts` → `npx drizzle-kit generate` →
`npx wrangler d1 migrations apply planner-db-eu --remote`. Never edit an applied migration.

Adding a new field to the encrypted set (see `src/lib/crypto.ts` and `src/db/scoped.ts`):
encrypt on every write path, decrypt on every read path for that field, then run
`scripts/encrypt-backfill.ts` once to encrypt whatever already exists in the database.

---

## Worked example: adding the Areas feature later

The schema was designed so new features are additive — here is the complete recipe,
proving no rewrite is needed.

1. **Schema** — in `src/db/schema.ts`, add a table and one nullable column each on
   `tasks` and `projects`:

   ```ts
   export const areas = sqliteTable('areas', {
     id: text('id').primaryKey(),
     userId: text('user_id').notNull().references(() => users.id),
     title: text('title').notNull(),
     position: real('position').notNull(),
     createdAt: integer('created_at').notNull(),
     updatedAt: integer('updated_at').notNull(),
     deletedAt: integer('deleted_at'),
   }, (t) => [index('areas_user_position_idx').on(t.userId, t.position)]);

   // on tasks and projects, add:
   areaId: text('area_id').references(() => areas.id, { onDelete: 'set null' }),
   ```

2. **Migration** — `npx drizzle-kit generate` writes a new file in `migrations/`
   (new table + two `ALTER TABLE ... ADD COLUMN` — additive, nothing rewritten),
   then `npx wrangler d1 migrations apply planner-db --remote`.

3. **API** — copy `src/api/projects.ts` to `src/api/areas.ts`, add `areas` functions
   to `scopedDb` (every query filters `userId`, same as the others), mount
   `app.route('/api/areas', areaRoutes)` in `src/index.ts`, add Zod schemas in
   `shared/schemas.ts`, and accept `areaId` in the task/project create+patch schemas.

4. **Mini App** — add an Areas select to `TaskSheet` (same pattern as the Project
   select) and, if wanted, an Areas filter chip row in `TasksTab`.

5. **Tests** — add `areas` cases to `test/tenancy.test.ts` (user B gets 404 on user
   A's areas) — the pattern is already there to copy.

Existing rows are untouched: `area_id` is NULL everywhere until used. This same
recipe covers Resources, Wishlist, Idea Bank, and Habits — they're all
"a user-owned table plus optional links".

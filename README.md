# Telegram Planner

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

### Back up your data (do this weekly — set a calendar reminder)

```
npx wrangler d1 export planner-db --remote --output backup-$(date +%F).sql
```

This writes a file like `backup-2026-08-25.sql` into the project folder — your whole
planner in one file. Keep a few recent ones somewhere safe (iCloud, external drive).
To restore onto a fresh database: `npx wrangler d1 execute planner-db --remote --file <backup file>`.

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
npm test                   # 55 tests: auth, tenancy, bot, dates, reminders
npm run deploy             # deploy PRODUCTION
npx wrangler deploy --env dev    # deploy the dev worker
```

To try the Mini App in a plain browser (no phone needed): start `npm run dev` and
`npm run dev --workspace web`, then open http://localhost:5173/dev.html.

Database changes: edit `src/db/schema.ts` → `npx drizzle-kit generate` →
`npx wrangler d1 migrations apply planner-db --remote`. Never edit an applied migration.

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

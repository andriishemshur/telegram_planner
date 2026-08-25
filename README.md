# Telegram Planner

A personal planner that lives entirely inside Telegram: a bot for fast capture and a
Mini App for organising. See [telegram-planner-spec.md](telegram-planner-spec.md) for the
full specification and [DECISIONS.md](DECISIONS.md) for deviations.

**Live:** https://planner.telegram-planner.workers.dev

## Development

Requires Node 22+ (installed at `~/.local/node` on this machine).

```
npm install          # install everything (root + web workspace)
npm run dev          # local Worker on http://localhost:8787
npm run deploy       # build Mini App + deploy Worker to Cloudflare
npm test             # run the test suites (from M2)
```

Deploys authenticate via `CLOUDFLARE_API_TOKEN` (token lives in
`~/.config/telegram-planner/cf_token`):

```
export CLOUDFLARE_API_TOKEN=$(cat ~/.config/telegram-planner/cf_token)
```

The full non-technical runbook (backups, token rotation, "bot stopped responding")
lands in Milestone 5.

import type { Env as WorkerEnv } from '../src/index';

declare global {
  namespace Cloudflare {
    interface Env extends WorkerEnv {
      TEST_MIGRATIONS: import('cloudflare:test').D1Migration[];
      BOT_TOKEN: string;
      TELEGRAM_WEBHOOK_SECRET: string;
      ENCRYPTION_KEY: string;
    }
  }
}

export {};

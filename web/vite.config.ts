import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    // Busts the persisted query cache on every build. Deliberately not the
    // hand-maintained package version: forgetting to bump it lets an old
    // cached response shape rehydrate into new code, which white-screens the
    // app. Costs one skeleton load after each deploy — a trade worth making.
    __BUILD_ID__: JSON.stringify(`${pkg.version}-${Date.now()}`),
  },
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../shared'),
    },
  },
  server: {
    fs: { allow: ['..'] },
    proxy: {
      '/api': 'http://localhost:8787',
      '/health': 'http://localhost:8787',
    },
  },
});

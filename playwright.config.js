import { createHash } from 'node:crypto';
import { defineConfig } from '@playwright/test';

// BASE_URL lets the same tests run against any server (e.g. an older checkout
// served with `python3 -m http.server`). Without it, the production build is
// served with `vite preview`.
// The tests build and serve their own copy on a dedicated port (never reusing a
// server that happens to be running, which could be serving an older build).
//
// Several checkouts (git worktrees) of this repo run tests on the same machine,
// so each one gets its own port, derived from the checkout folder: 4318–5117.
// It is deterministic, so the runner and every worker process (which load this
// file again) agree on it. It skips 4317 (the old fixed port, still used by
// branches made before this change), 4173 and 5173 (vite preview/dev defaults).
// E2E_PORT overrides it.
const folderPort = 4318 + (createHash('sha256').update(import.meta.dirname).digest().readUInt32BE(0) % 800);
const TEST_PORT = Number(process.env.E2E_PORT) || folderPort;
const baseURL = process.env.BASE_URL || `http://localhost:${TEST_PORT}/`;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: [['list']],
  // Some flows wait on several fake-Supabase round trips; on a loaded machine (or CI)
  // the default 5 s for expect() is occasionally too short.
  expect: { timeout: 10_000 },
  use: { baseURL, serviceWorkers: 'block', locale: 'es-ES', timezoneId: 'Europe/Madrid' },
  webServer: process.env.BASE_URL ? undefined : {
    command: `npm run build -- --outDir .e2e-dist && npx vite preview --outDir .e2e-dist --port ${TEST_PORT} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});

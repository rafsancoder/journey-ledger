import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const apiPort = Number(process.env.JOURNEYLEDGER_PORT ?? 8787);
const webPort = Number(process.env.JOURNEYLEDGER_WEB_PORT ?? 5173);

// One config for dev server, build and tests. Vitest reads the `test` block.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Bind to loopback only: the dev server must not be exposed on the network.
    host: '127.0.0.1',
    port: webPort,
    strictPort: true,
    // The service writes screenshots and reports under ./data. Vite must not watch them: on Windows
    // a watched folder cannot be renamed (the report is published by renaming its temp folder:
    // EPERM), and every written report page would reload the browser. (Day 11, finding F-01.)
    watch: { ignored: ['**/data/**', '**/.journeyledger/**', '**/evidence/**'] },
    // The browser only ever talks to this origin; Vite forwards /api to the local service.
    proxy: { '/api': { target: `http://127.0.0.1:${apiPort}` } },
  },
  test: {
    environment: 'jsdom',
    include: [
      'src/**/*.test.{ts,tsx}',
      'shared/**/*.test.ts',
      'server/**/*.test.ts',
      'cli/**/*.test.ts',
      'examples/**/*.test.mjs',
    ],
    setupFiles: ['src/test/setup.ts'],
    // Many files start a real Chromium. Unlimited parallelism (one worker per core) made their
    // time limits flaky once the suite grew; a smaller pool keeps them reliable. (Day 16)
    maxWorkers: 4,
  },
});

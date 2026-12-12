import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// One config for dev server, build and tests. Vitest reads the `test` block.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Bind to loopback only: the dev server must not be exposed on the network.
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
  },
});

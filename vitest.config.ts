import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { readBuildMeta } from './buildMeta';

const buildMeta = readBuildMeta();

export default defineConfig({
  plugins: [react()],
  define: {
    // Same globals as vite.config.ts so unit tests see the injected build meta.
    __APP_VERSION__: JSON.stringify(buildMeta.__APP_VERSION__),
    __BUILD_SHA__: JSON.stringify(buildMeta.__BUILD_SHA__),
    __BUILD_DATE__: JSON.stringify(buildMeta.__BUILD_DATE__),
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/testSetup.ts'],
    // The integration tests drive the whole app, import files and export them;
    // under a loaded machine they need more than the default five seconds.
    // On Windows, cap forks worker concurrency to avoid worker-spawn and CPU thrashing across 160+ JSDOM files.
    maxWorkers: process.platform === 'win32' ? 4 : undefined,
    testTimeout: 20000,
  },
});

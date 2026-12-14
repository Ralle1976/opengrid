import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

// Shared by vite.config.ts and vitest.config.ts so the app and the unit tests
// see the same build-time globals. Everything is read locally from the working
// copy; there is no network access.
export function readBuildMeta(): { __APP_VERSION__: string; __BUILD_SHA__: string; __BUILD_DATE__: string } {
  const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { version: string };

  // Tarball checkouts and odd CI environments may have no git metadata;
  // the badge then degrades to "unknown" instead of failing the build.
  let sha = 'unknown';
  try {
    sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    // keep the "unknown" fallback
  }

  return {
    __APP_VERSION__: pkg.version,
    __BUILD_SHA__: sha,
    __BUILD_DATE__: new Date().toISOString(),
  };
}

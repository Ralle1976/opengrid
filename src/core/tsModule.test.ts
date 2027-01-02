import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const loader = pathToFileURL(path.join(root, 'scripts/lib/tsModule.mjs')).href;

// The manual, the wiki pages and the drift gate are built from the sources of the app: a script
// reads them with the compiler that is installed. TypeScript 7 moved that compiler from the root
// of its package to `typescript/sync`, and every one of them stopped with "reading 'CommonJS'"
// (#135). The loader runs in a Node of its own here, the way the gate runs it.
function exportsOf(file: string) {
  const result = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      `import { loadModule } from ${JSON.stringify(loader)};\n` +
        `console.log(JSON.stringify(loadModule(${JSON.stringify(root)}, ${JSON.stringify(file)})));`,
    ],
    { encoding: 'utf8' },
  );
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout);
}

describe('the loader that reads the sources of the app for the documentation scripts', () => {
  it('reads a TypeScript source with the compiler that is installed', () => {
    const limits = exportsOf('src/engine/limits.ts');
    expect(limits.MAX_ROWS).toBe(10_000);
    expect(limits.MAX_COLUMNS).toBe(256);
    // A value the source computes and does not spell out: the module ran.
    expect(limits.IMPORT_MAX_FILE_BYTES).toBe(16 * 1024 * 1024);
  });

  it('gives a JSON file its default, as the bundler gives it to the app', () => {
    const manifest = JSON.parse(readFileSync(path.join(root, 'src/help/videoManifest.json'), 'utf8'));
    expect(exportsOf('src/help/helpVideos.ts').VIDEO_MANIFEST).toEqual(manifest);
  });
});

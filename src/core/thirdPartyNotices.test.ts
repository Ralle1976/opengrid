/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import notices from '../../THIRD_PARTY_NOTICES.md?raw';
import lockfile from '../../package-lock.json?raw';

interface LockEntry {
  version?: string;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

interface LockPackage {
  // The path of the entry in package-lock.json, `node_modules/<name>` at the top.
  path: string;
  entry: LockEntry;
}

interface NoticeRow {
  version: string;
  licence: string;
}

const lock = JSON.parse(lockfile) as { packages: Record<string, LockEntry> };

// One row of the table: `| `name` | 1.2.3 | LICENCE | … |`
function parseNotices(markdown: string): Record<string, NoticeRow> {
  const rows: Record<string, NoticeRow> = {};
  for (const line of markdown.split('\n')) {
    const match = /^\| `([\w@/.-]+)` \| (\S+) \| (\S+) \|/.exec(line);
    if (match) rows[match[1]] = { version: match[2], licence: match[3] };
  }
  return rows;
}

// What `name` resolves to for the package installed at `from`, the root being empty:
// the nearest `node_modules` folder, like a bundler looks it up.
function resolvePackage(from: string, name: string): LockPackage | undefined {
  let dir = from;
  for (;;) {
    const path = [dir, 'node_modules', name].filter(Boolean).join('/');
    const entry = lock.packages[path];
    if (entry) return { path, entry };
    if (dir === '') return undefined;
    const cut = dir.lastIndexOf('/node_modules/');
    dir = cut < 0 ? '' : dir.slice(0, cut);
  }
}

// Every package the bundle can reach: the production dependencies, and theirs.
function productionClosure(): Map<string, LockPackage> {
  const reached = new Map<string, LockPackage>();
  const queue: LockPackage[] = [{ path: '', entry: lock.packages[''] }];
  for (let next = queue.pop(); next; next = queue.pop()) {
    const { path, entry } = next;
    const requires = Object.keys({
      ...entry.dependencies,
      ...entry.optionalDependencies,
      ...entry.peerDependencies,
    });
    for (const name of requires) {
      const resolved = resolvePackage(path, name);
      if (!resolved) throw new Error(`${name} is required but not installed`);
      const seen = reached.get(name);
      if (seen && seen.path !== resolved.path) {
        throw new Error(`${name} is installed twice; the table has one row per name`);
      }
      if (seen) continue;
      reached.set(name, resolved);
      queue.push(resolved);
    }
  }
  return reached;
}

function installedLicence(name: string): string {
  const proc = (
    globalThis as {
      process?: {
        cwd: () => string;
        getBuiltinModule?: (id: string) => {
          readFileSync: (path: string, encoding: string) => string;
        };
      };
    }
  ).process;
  const fs = proc?.getBuiltinModule?.('node:fs');
  if (!fs || !proc) throw new Error('node:fs builtin module unavailable in test runtime');
  const manifest = JSON.parse(
    fs.readFileSync(`${proc.cwd()}/node_modules/${name}/package.json`, 'utf-8')
  ) as { license?: string | { type?: string } };
  return typeof manifest.license === 'string' ? manifest.license : (manifest.license?.type ?? '');
}

describe('THIRD_PARTY_NOTICES.md', () => {
  const rows = parseNotices(notices);
  const closure = productionClosure();

  it('lists every package the production bundle is built from, and nothing else', () => {
    expect(Object.keys(rows).sort()).toEqual([...closure.keys()].sort());
  });

  it('names the version package-lock.json pins', () => {
    for (const [name, row] of Object.entries(rows)) {
      expect(row.version, name).toBe(closure.get(name)?.entry.version);
    }
  });

  it('names the licence the installed package declares', () => {
    for (const [name, row] of Object.entries(rows)) {
      expect(row.licence, name).toBe(installedLicence(name));
    }
  });
});

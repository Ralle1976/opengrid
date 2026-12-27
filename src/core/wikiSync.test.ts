/// <reference types="vite/client" />
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import wikiSync from '../../scripts/wiki-sync.mjs?raw';

// A repository with its pages and a remote, and beside it a bare repository that stands in for
// the wiki of the project on GitHub.
let code = '';
let remote = '';
let wiki = '';
let emptyGitConfig = '';

// Nothing the surrounding checkout or the Git configuration of the developer says is passed down.
const ENV: NodeJS.ProcessEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/^(GIT_|OPENGRID_WIKI_URL)/.test(key))
);
ENV.GIT_CONFIG_NOSYSTEM = '1';

type Report = { status: number | null; stdout: string; stderr: string };

function run(command: string, args: string[], cwd = code) {
  return spawnSync(command, args, { cwd, encoding: 'utf8', env: ENV });
}

const git = (...args: string[]) => run('git', args);
// A hook and the gate write their report to the error stream, so both streams are read together.
const report = (result: Report) => result.stdout + result.stderr;

function write(file: string, text: string, into = code) {
  const target = path.join(into, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, text);
}

/** The gate as this repository carries it, run against the local wiki. */
const sync = (...flags: string[]) =>
  spawnSync(process.execPath, ['scripts/wiki-sync.mjs', ...flags], {
    cwd: code,
    encoding: 'utf8',
    env: { ...ENV, OPENGRID_WIKI_URL: wiki },
  });

// A new text of the first page, committed on the branch that is checked out.
function pageRewritten(as: string) {
  write('docs/wiki/Home.md', `# Home\n\nThe first page, as ${as} wrote it.\n`);
  git('add', '.');
  const result = git('commit', '-q', '-s', '-m', `docs: the page as ${as} wrote it`);
  expect(result.status, report(result)).toBe(0);
}

const wikiFiles = () => run('git', ['ls-tree', '--name-only', 'HEAD'], wiki).stdout.trim().split('\n');

beforeEach(() => {
  code = mkdtempSync(path.join(tmpdir(), 'opengrid-wiki-code-'));
  remote = `${code}-remote.git`;
  wiki = `${code}-wiki.git`;
  emptyGitConfig = `${code}-empty.gitconfig`;
  writeFileSync(emptyGitConfig, '');
  ENV.GIT_CONFIG_GLOBAL = emptyGitConfig;
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Dev');
  git('config', 'user.email', 'dev@example.invalid');
  write('scripts/wiki-sync.mjs', wikiSync);
  write('docs/wiki/Home.md', '# Home\n\nThe first page.\n');
  write('docs/wiki/Import.md', '# Import\n\nA file is read by its bytes.\n');
  git('add', '.');
  git('commit', '-q', '-s', '-m', 'docs: the pages');
  run('git', ['init', '-q', '--bare', remote], tmpdir());
  run('git', ['init', '-q', '--bare', wiki], tmpdir());
  git('remote', 'add', 'origin', remote);
  git('push', '-q', '-u', 'origin', 'main');
});

afterEach(() => {
  for (const dir of [code, remote, wiki, emptyGitConfig]) rmSync(dir, { recursive: true, force: true });
});

describe('the published wiki against the pages under docs/wiki', () => {
  it('names every page a wiki without pages lacks, and fails', () => {
    const check = sync('--check');
    expect(check.status).toBe(1);
    expect(report(check)).toContain('[wiki] BLOCKED — the published wiki and origin/main differ (2 gap(s))');
    expect(report(check)).toContain('Home.md: not in the wiki');
    expect(report(check)).toContain('Import.md: not in the wiki');
  });

  it('writes the pages of a pushed ref into the wiki in a signed commit, and passes from then on', () => {
    const published = sync('--publish');
    expect(published.status, report(published)).toBe(0);
    expect(report(published)).toContain('[wiki] published 2 pages from origin/main');
    expect(run('git', ['log', '-1', '--format=%s%n%(trailers:unfold)'], wiki).stdout).toContain(
      'Signed-off-by: Dev <dev@example.invalid>'
    );
    expect(wikiFiles()).toEqual(['Home.md', 'Import.md']);
    expect(run('git', ['show', 'HEAD:Home.md'], wiki).stdout).toBe('# Home\n\nThe first page.\n');

    const check = sync('--check');
    expect(check.status, report(check)).toBe(0);
    expect(report(check)).toContain('[wiki] PASS (the published wiki and origin/main say the same, 2 pages)');
    const again = sync('--publish');
    expect(again.status, report(again)).toBe(0);
    expect(report(again)).toContain('[wiki] up to date (2 pages)');
    expect(run('git', ['rev-list', '--count', '--all'], wiki).stdout.trim()).toBe('1');
  });

  it('refuses a ref that is on no remote, and leaves the wiki as it was', () => {
    git('checkout', '-q', '-b', 'feature');
    pageRewritten('a branch');
    const refused = sync('--publish', 'feature');
    expect(refused.status).toBe(1);
    expect(report(refused)).toContain('feature is on no remote (1 commit(s) not pushed)');
    expect(run('git', ['rev-list', '--count', '--all'], wiki).stdout.trim()).toBe('0');
  });

  it('names a page the wiki changed and one it holds alone, and takes that page away but not the footers', () => {
    expect(sync('--publish').status).toBe(0);
    // Somebody wrote in the wiki by hand.
    const hand = `${code}-hand`;
    run('git', ['clone', '-q', wiki, hand], tmpdir());
    try {
      write('Home.md', '# Home\n\nChanged by hand.\n', hand);
      write('Notes.md', '# Notes\n', hand);
      write('_Footer.md', 'The footer of the wiki.\n', hand);
      run('git', ['add', '-A'], hand);
      run('git', ['-c', 'user.name=Somebody', '-c', 'user.email=somebody@example.invalid', 'commit', '-q', '-m', 'by hand'], hand);
      run('git', ['push', '-q', 'origin', 'HEAD'], hand);
    } finally {
      rmSync(hand, { recursive: true, force: true });
    }
    pageRewritten('the repository');
    git('push', '-q', 'origin', 'main');

    const check = sync('--check');
    expect(check.status).toBe(1);
    expect(report(check)).toContain('Home.md: the wiki shows another text than origin/main');
    expect(report(check)).toContain('Notes.md: in the wiki, not in the repository');
    expect(report(check)).not.toContain('_Footer.md');

    const published = sync('--publish');
    expect(published.status, report(published)).toBe(0);
    expect(report(published)).toContain('removed 1 page(s)');
    expect(wikiFiles()).toEqual(['Home.md', 'Import.md', '_Footer.md']);
    expect(run('git', ['show', 'HEAD:Home.md'], wiki).stdout).toBe('# Home\n\nThe first page, as the repository wrote it.\n');
    expect(run('git', ['show', 'HEAD:_Footer.md'], wiki).stdout).toBe('The footer of the wiki.\n');
    expect(sync('--check').status).toBe(0);
  });

  it('names the one step that makes the wiki, while the repository has no wiki yet (#65)', () => {
    // GitHub creates the wiki of a repository when its first page is saved in the browser, and by
    // nothing else: until then the check says so and passes, and the publish refuses to guess.
    wiki = `${code}-nothing.git`;
    const check = sync('--check');
    expect(check.status).toBe(0);
    expect(report(check)).toContain('[wiki] NOTE — the wiki of the repository has no pages yet');
    expect(report(check)).toContain('https://github.com/Ralle1976/opengrid/wiki/_new');
    expect(report(check)).toContain('npm run docs:publish-wiki');

    const publish = sync('--publish');
    expect(publish.status).toBe(1);
    expect(report(publish)).toContain('[wiki] BLOCKED — the wiki of the repository does not exist yet');
    expect(report(publish)).toContain('https://github.com/Ralle1976/opengrid/wiki/_new');
  });

  it('names the missing wiki as well where Git takes the location for a URL, as it does a Windows path (#73)', () => {
    // A Windows path carries a colon in its drive letter, and Git reads a location with a colon as
    // a URL: of a folder that is not there it then says "does not appear to be a git repository",
    // not "does not exist". A file URL puts Git in that position on every platform.
    wiki = pathToFileURL(`${code}-nothing.git`).href;
    const check = sync('--check');
    expect(check.status, report(check)).toBe(0);
    expect(report(check)).toContain('[wiki] NOTE — the wiki of the repository has no pages yet');

    const publish = sync('--publish');
    expect(publish.status, report(publish)).toBe(1);
    expect(report(publish)).toContain('[wiki] BLOCKED — the wiki of the repository does not exist yet');
  });
});

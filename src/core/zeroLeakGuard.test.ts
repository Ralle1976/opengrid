/// <reference types="vite/client" />
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import guard from '../../scripts/zero-leak-guard.mjs?raw';

let clone = '';
let remote = '';
let emptyGitConfig = '';

const ENV: NodeJS.ProcessEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/^(GIT_|ZERO_LEAK_)/.test(key)),
);
ENV.GIT_CONFIG_NOSYSTEM = '1';

function run(command: string, args: string[], cwd = clone) {
  return spawnSync(command, args, { cwd, encoding: 'utf8', env: ENV });
}

const git = (...args: string[]) => run('git', args);
const runGuard = (...flags: string[]) => run(process.execPath, ['scripts/zero-leak-guard.mjs', ...flags]);

function write(file: string, content: string) {
  const target = path.join(clone, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}

// Built dynamically so this test file does not trigger the guard it verifies.
const PRIVATE_EMAIL = ['dev', '@', 'null', '.local'].join('');
const PRIVATE_HOST = ['nas', '.lan'].join('');

beforeEach(() => {
  clone = mkdtempSync(path.join(tmpdir(), 'opengrid-zlg-'));
  remote = `${clone}-remote.git`;
  emptyGitConfig = `${clone}-empty.gitconfig`;
  writeFileSync(emptyGitConfig, '');
  ENV.GIT_CONFIG_GLOBAL = emptyGitConfig;
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Dev');
  git('config', 'user.email', 'dev@example.invalid');
  run('git', ['init', '-q', '--bare', remote], tmpdir());
  git('remote', 'add', 'origin', remote);

  write('scripts/zero-leak-guard.mjs', guard);
  write('README.md', '# clean\n');
  git('add', '.');
  git('commit', '-q', '-m', 'chore: initial');
  git('push', '-q', '-u', 'origin', 'main');
});

afterEach(() => {
  rmSync(clone, { recursive: true, force: true });
  rmSync(remote, { recursive: true, force: true });
  rmSync(emptyGitConfig, { force: true });
});

describe('zero-leak guard --history scope (#60)', () => {
  it('ignores stale unpublished local branches', () => {
    git('checkout', '-q', '-b', 'stale-local');
    write('scratch.txt', `host ${PRIVATE_HOST}\n`);
    git('add', 'scratch.txt');
    git('commit', '-q', '-m', `chore: local only ${PRIVATE_EMAIL}`);
    git('checkout', '-q', 'main');

    const result = runGuard('--history');
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain('[ZERO-LEAK-GUARD] PASS');
  });

  it('catches leaks on HEAD even when not pushed', () => {
    write('leak.txt', `host ${PRIVATE_HOST}\n`);
    git('add', 'leak.txt');
    git('commit', '-q', '-m', 'chore: leak on head');

    const result = runGuard('--history');
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('private-domain');
  });

  it('catches leaks on a published remote branch', () => {
    git('checkout', '-q', '-b', 'published-leak');
    write('remote-leak.txt', `host ${PRIVATE_HOST}\n`);
    git('add', 'remote-leak.txt');
    git('commit', '-q', '-m', 'chore: published leak');
    git('push', '-q', '-u', 'origin', 'published-leak');
    git('checkout', '-q', 'main');

    const result = runGuard('--history');
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('private-domain');
  });

  it('catches leaks on an extra ref passed via --history-ref', () => {
    git('checkout', '-q', '-b', 'push-target');
    write('target-leak.txt', `host ${PRIVATE_HOST}\n`);
    git('add', 'target-leak.txt');
    git('commit', '-q', '-m', 'chore: leak on push target');
    const sha = git('rev-parse', 'HEAD').stdout.trim();
    git('checkout', '-q', 'main');

    const result = runGuard('--history', '--history-ref', sha);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('private-domain');
  });
});

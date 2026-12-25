/// <reference types="vite/client" />
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import commitMsgHook from '../../.githooks/commit-msg?raw';
import preCommitHook from '../../.githooks/pre-commit?raw';
import prePushHook from '../../.githooks/pre-push?raw';
import dcoCheck from '../../scripts/dco-check.mjs?raw';
import guard from '../../scripts/zero-leak-guard.mjs?raw';

// A throwaway clone with the hooks of this repository armed, as a contributor's clone has them,
// and a remote of its own to push to.
let clone = '';
let remote = '';
let emptyGitConfig = '';

// The clone brings its own identity and hooks, so nothing the surrounding checkout or the Git
// configuration of the developer says about Git is passed down.
const ENV: NodeJS.ProcessEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/^(GIT_|ZERO_LEAK_)/.test(key)),
);
ENV.GIT_CONFIG_NOSYSTEM = '1';

type Report = { status: number | null; stdout: string; stderr: string };

function run(command: string, args: string[], cwd = clone) {
  return spawnSync(command, args, { cwd, encoding: 'utf8', env: ENV });
}

const git = (...args: string[]) => run('git', args);
const commit = (message: string, flags: string[] = []) => git('commit', '-q', '--allow-empty', ...flags, '-m', message);
const guardRun = (...args: string[]) => run(process.execPath, ['scripts/zero-leak-guard.mjs', ...args]);
const dco = (...args: string[]) => run(process.execPath, ['scripts/dco-check.mjs', ...args]);
// A hook writes its report to the error stream, so both streams are read together.
const report = (result: Report) => result.stdout + result.stderr;
const head = () => git('rev-parse', 'HEAD').stdout.trim();

function write(file: string, content: string, mode?: number) {
  const target = path.join(clone, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content, { mode });
}

// A line the guard forbids, put together from parts so that the guard reading this test finds none.
const LEAK = ['build', 'internal'].join('.');

// The gate as this repository carries it: its scripts and its hooks, armed, on top of a commit
// that was made before it and that the DCO baseline lists.
function bringTheGate() {
  write('legacy.txt', 'made before the gate\n');
  git('add', '.');
  git('commit', '-q', '-m', 'chore: made before the gate');
  const first = head();
  write('scripts/zero-leak-guard.mjs', guard);
  write('scripts/dco-check.mjs', dcoCheck);
  write('scripts/dco-baseline.txt', `${first}\n`);
  write('.githooks/pre-commit', preCommitHook, 0o755);
  write('.githooks/commit-msg', commitMsgHook, 0o755);
  write('.githooks/pre-push', prePushHook, 0o755);
  git('config', 'core.hooksPath', '.githooks');
  git('add', '.');
  const signed = commit('feat: the gate', ['-s']);
  expect(signed.status, report(signed)).toBe(0);
}

// Two branches that were never pushed: one holds a line the guard forbids, the other a commit
// without a sign-off. The hooks would have refused both; a rebased branch or a tool leaves them.
function staleBranches() {
  git('checkout', '-q', '-b', 'leaky');
  write('notes.txt', `the build runs on ${LEAK}\n`);
  git('add', '.');
  const leak = commit('fix: a line the guard forbids', ['-s', '--no-verify']);
  expect(leak.status, report(leak)).toBe(0);
  git('checkout', '-q', 'main');
  git('checkout', '-q', '-b', 'unsigned');
  const bare = commit('fix: no sign-off', ['--no-verify']);
  expect(bare.status, report(bare)).toBe(0);
  git('checkout', '-q', 'main');
}

beforeEach(() => {
  clone = mkdtempSync(path.join(tmpdir(), 'opengrid-history-gates-'));
  remote = `${clone}-remote.git`;
  emptyGitConfig = `${clone}-empty.gitconfig`;
  writeFileSync(emptyGitConfig, '');
  ENV.GIT_CONFIG_GLOBAL = emptyGitConfig;
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Dev');
  git('config', 'user.email', 'dev@example.invalid');
  run('git', ['init', '-q', '--bare', remote], tmpdir());
});

afterEach(() => {
  rmSync(clone, { recursive: true, force: true });
  rmSync(remote, { recursive: true, force: true });
  rmSync(emptyGitConfig, { force: true });
});

describe('the history gates read what is published or about to be (the armed hooks in a temporary clone)', () => {
  it('let a push pass while a branch that was never pushed holds a finding (#60)', () => {
    bringTheGate();
    staleBranches();
    const hygiene = guardRun('--worktree', '--history');
    expect(hygiene.status, report(hygiene)).toBe(0);
    expect(dco('--history').status).toBe(0);
    const push = git('push', remote, 'main');
    expect(push.status, report(push)).toBe(0);
    expect(report(push)).toContain('[ZERO-LEAK-GUARD] PASS');
    expect(report(push)).toContain('[DCO] PASS');
  });

  it('read the finding once its commit is on a remote-tracking ref, and no more once the ref is gone', () => {
    bringTheGate();
    staleBranches();
    git('update-ref', 'refs/remotes/origin/leaky', 'leaky');
    const seen = guardRun('--history');
    expect(seen.status).not.toBe(0);
    expect(seen.stderr).toContain('notes.txt');
    git('update-ref', '-d', 'refs/remotes/origin/leaky');
    const gone = guardRun('--history');
    expect(gone.status, report(gone)).toBe(0);
  });

  it('stop the push of the branch itself on the commit the hook hands over', () => {
    bringTheGate();
    staleBranches();
    const push = git('push', remote, 'leaky');
    expect(push.status).not.toBe(0);
    expect(report(push)).toContain('[ZERO-LEAK-GUARD] BLOCKED');
    expect(report(push)).toContain('notes.txt');
    expect(git('ls-remote', remote).stdout).not.toContain('leaky');
  });

  it('read a commit without a sign-off in the same way', () => {
    bringTheGate();
    staleBranches();
    expect(dco('--history').status).toBe(0);
    git('update-ref', 'refs/remotes/origin/unsigned', 'unsigned');
    const seen = dco('--history');
    expect(seen.status).not.toBe(0);
    expect(seen.stderr).toContain('[DCO] BLOCKED');
    git('update-ref', '-d', 'refs/remotes/origin/unsigned');
    const push = git('push', remote, 'unsigned');
    expect(push.status).not.toBe(0);
    expect(report(push)).toContain('[DCO] BLOCKED');
    expect(git('ls-remote', remote).stdout).not.toContain('unsigned');
  });

  it('read the branch that is checked out, the way CI reads it', () => {
    bringTheGate();
    write('notes.txt', `the build runs on ${LEAK}\n`);
    git('add', '.');
    const leak = commit('fix: on the checked-out branch', ['-s', '--no-verify']);
    expect(leak.status, report(leak)).toBe(0);
    const seen = guardRun('--history');
    expect(seen.status).not.toBe(0);
    expect(seen.stderr).toContain('notes.txt');
  });

  it('find nothing in a repository that has no commit yet', () => {
    // A repository without a commit has no published history; Git says so, and that is no finding.
    write('scripts/zero-leak-guard.mjs', guard);
    const hygiene = guardRun('--worktree', '--history');
    expect(hygiene.status, report(hygiene)).toBe(0);
  });
});

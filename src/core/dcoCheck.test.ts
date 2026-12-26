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

// A throwaway clone with the hooks of this repository armed, as a contributor's clone has them.
let clone = '';
let remote = '';
let emptyGitConfig = '';
// The history of this repository in little: a commit made before the gate, then the gate itself.
let first = '';
let gate = '';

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
const dco = (...flags: string[]) => run(process.execPath, ['scripts/dco-check.mjs', ...flags]);
// A hook writes its report to the error stream, so both streams are read together.
const report = (result: Report) => result.stdout + result.stderr;
const head = () => git('rev-parse', 'HEAD').stdout.trim();

function write(file: string, content: string, mode?: number) {
  const target = path.join(clone, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content, { mode });
}

const baseline = (...shas: string[]) => write('scripts/dco-baseline.txt', `${shas.join('\n')}\n`);

// The gate as this repository carries it: its scripts and its hooks, armed.
function installGate() {
  write('scripts/zero-leak-guard.mjs', guard);
  write('scripts/dco-check.mjs', dcoCheck);
  write('.githooks/pre-commit', preCommitHook, 0o755);
  write('.githooks/commit-msg', commitMsgHook, 0o755);
  write('.githooks/pre-push', prePushHook, 0o755);
  git('config', 'core.hooksPath', '.githooks');
}

function bringTheGate() {
  write('legacy.txt', 'made before the gate\n');
  git('add', '.');
  const before = git('commit', '-q', '-m', 'chore: made before the gate');
  expect(before.status, report(before)).toBe(0);
  first = head();
  installGate();
  git('add', '.');
  const signed = commit('feat: the gate', ['-s']);
  expect(signed.status, report(signed)).toBe(0);
  gate = head();
}

// A commit that skipped the hooks, the way a tool or a rebased branch leaves one.
function slippedCommit(message: string) {
  const result = commit(message, ['--no-verify']);
  expect(result.status, report(result)).toBe(0);
  return head();
}

beforeEach(() => {
  clone = mkdtempSync(path.join(tmpdir(), 'opengrid-dco-'));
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

describe('DCO sign-off gate (the armed hooks of this repository in a temporary clone)', () => {
  it('stops a commit without a sign-off before it exists, and says how to sign', () => {
    bringTheGate();
    const result = commit('chore: no sign-off');
    expect(result.status).not.toBe(0);
    expect(report(result)).toContain('[DCO] BLOCKED');
    expect(report(result)).toContain('git commit -s');
    expect(head()).toBe(gate);
  });

  it('does not take a commented-out line for a sign-off', () => {
    bringTheGate();
    const result = git('commit', '-q', '--allow-empty', '-m', 'chore: commented out', '-m', '# Signed-off-by: Dev <dev@example.invalid>');
    expect(result.status).not.toBe(0);
    expect(report(result)).toContain('[DCO] BLOCKED');
    expect(head()).toBe(gate);
  });

  it('lets a signed commit through', () => {
    bringTheGate();
    baseline(first);
    const result = commit('feat: signed', ['-s']);
    expect(result.status, report(result)).toBe(0);
    expect(report(result)).toContain('[DCO] PASS');
    expect(dco('--history').status).toBe(0);
  });

  it('reads a sign-off that an editor on Windows folded', () => {
    bringTheGate();
    baseline(first);
    write('message.txt', 'fix: folded\r\n\r\nSigned-off-by: Dev\r\n <dev@example.invalid>\r\n');
    const result = git('commit', '-q', '--allow-empty', '-F', 'message.txt');
    expect(result.status, report(result)).toBe(0);
    // Git strips the line ends when it stores the message, so the history reads it the same.
    expect(dco('--history').status).toBe(0);
  });

  it('does not ask a merge commit for a sign-off of its own', () => {
    bringTheGate();
    baseline(first);
    git('checkout', '-q', '-b', 'feature');
    // Another trailer ahead of the sign-off must not hide it.
    const reviewed = git('commit', '-q', '--allow-empty', '-s', '-m', 'feat: on a branch', '-m', 'Reviewed-by: Rev <rev@example.invalid>');
    expect(reviewed.status, report(reviewed)).toBe(0);
    git('checkout', '-q', '-');
    const merge = git('merge', '--no-ff', '--no-edit', 'feature');
    expect(merge.status, report(merge)).toBe(0);
    expect(git('rev-list', '--count', 'HEAD').stdout.trim()).toBe('4');
    expect(dco('--history').stdout).toContain('3 commits, 1 in baseline');
  });

  it('does not take a merge that is open in name only for a merge', () => {
    bringTheGate();
    // A MERGE_HEAD that names HEAD makes a commit with one parent, which nobody else checks.
    write('.git/MERGE_HEAD', `${gate}\n`);
    const result = commit('chore: no merge in progress');
    expect(result.status).not.toBe(0);
    expect(report(result)).toContain('[DCO] BLOCKED');
    expect(head()).toBe(gate);
  });

  it('stops the push when a commit slipped past the hook', () => {
    bringTheGate();
    baseline(first);
    const slipped = slippedCommit('fix: slipped through');
    const check = dco('--history');
    expect(check.status).not.toBe(0);
    expect(check.stderr).toContain(slipped.slice(0, 7));
    const push = git('push', remote, 'HEAD');
    expect(push.status).not.toBe(0);
    expect(report(push)).toContain('[DCO] BLOCKED');
    expect(git('ls-remote', remote).stdout.trim()).toBe('');
  });

  it('leaves a local branch that was never pushed out of the history (#69)', () => {
    bringTheGate();
    baseline(first);
    git('checkout', '-q', '-b', 'wip');
    slippedCommit('wip: neither signed nor pushed');
    git('checkout', '-q', 'main');
    const check = dco('--history');
    expect(check.status, report(check)).toBe(0);
    const push = git('push', remote, 'main');
    expect(push.status, report(push)).toBe(0);
  });

  it('reads the ref a push is about to publish, though it is on no remote yet (#69)', () => {
    bringTheGate();
    baseline(first);
    git('checkout', '-q', '-b', 'feature');
    const slipped = slippedCommit('fix: slipped on a branch');
    git('checkout', '-q', 'main');
    expect(dco('--history').status).toBe(0);
    const push = git('push', remote, 'feature');
    expect(push.status).not.toBe(0);
    expect(report(push)).toContain('[DCO] BLOCKED');
    expect(report(push)).toContain(slipped.slice(0, 7));
    expect(git('ls-remote', remote).stdout.trim()).toBe('');
  });

  it('reads an unsigned commit that reached a remote, on whatever branch it is', () => {
    bringTheGate();
    baseline(first);
    git('remote', 'add', 'origin', remote);
    git('checkout', '-q', '-b', 'feature');
    slippedCommit('fix: slipped on a branch');
    git('push', '-q', '--no-verify', '-u', 'origin', 'feature');
    git('checkout', '-q', 'main');
    const check = dco('--history');
    expect(check.status).not.toBe(0);
    expect(check.stderr).toContain('[DCO] BLOCKED');
  });

  it('does not let the baseline cover a commit made after the gate', () => {
    bringTheGate();
    const slipped = slippedCommit('fix: slipped through');
    baseline(first, slipped);
    const check = dco('--history');
    expect(check.status).not.toBe(0);
    expect(check.stderr).toContain(slipped.slice(0, 7));
    expect(check.stderr).toContain('made after the gate');
  });

  it('passes a commit made before the gate once it is listed', () => {
    bringTheGate();
    const unlisted = dco('--history');
    expect(unlisted.status).not.toBe(0);
    expect(unlisted.stderr).toContain(first.slice(0, 7));
    baseline(first);
    const listed = dco();
    expect(listed.status, report(listed)).toBe(0);
    expect(listed.stdout).toContain('2 commits, 1 in baseline');
  });

  it('reports a listed commit that is gone without failing', () => {
    bringTheGate();
    baseline(first, '0'.repeat(40));
    const check = dco('--history');
    expect(check.status, report(check)).toBe(0);
    expect(check.stderr).toContain('not in this history');
  });

  it('leaves a stash and a note out of the history', () => {
    bringTheGate();
    baseline(first);
    write('legacy.txt', 'work in progress\n');
    git('stash');
    git('notes', 'add', '-m', 'a note');
    const check = dco('--history');
    expect(check.status, report(check)).toBe(0);
    expect(check.stdout).toContain('2 commits');
  });

  it('agrees in both modes on a sign-off forged inside another trailer', () => {
    bringTheGate();
    baseline(first);
    const forged = git(
      'commit',
      '--allow-empty',
      '-q',
      '--no-verify',
      '-m',
      'fix: forged',
      '-m',
      'Reviewed-by: Rev <rev@example.invalid>\x1fSigned-off-by: Dev <dev@example.invalid>',
    );
    expect(forged.status, report(forged)).toBe(0);
    expect(dco('--history').status).not.toBe(0);
    // The hook reads the same message when the commit is amended, and refuses it too.
    const amended = git('commit', '--amend', '--no-edit', '--allow-empty');
    expect(amended.status).not.toBe(0);
    expect(report(amended)).toContain('[DCO] BLOCKED');
  });

  it('fails when Git does not answer, instead of passing an empty history', () => {
    bringTheGate();
    const outside = mkdtempSync(path.join(tmpdir(), 'opengrid-dco-not-a-repo-'));
    try {
      const check = run(process.execPath, [path.join(clone, 'scripts/dco-check.mjs'), '--history'], outside);
      expect(check.status).not.toBe(0);
      expect(report(check)).toContain('[DCO] FAILED');
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('passes a repository without a commit', () => {
    bringTheGate();
    const empty = `${clone}-empty`;
    run('git', ['init', '-q', empty], tmpdir());
    try {
      const check = run(process.execPath, [path.join(clone, 'scripts/dco-check.mjs'), '--history'], empty);
      expect(check.status, report(check)).toBe(0);
      expect(check.stdout).toContain('0 commits');
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });

});

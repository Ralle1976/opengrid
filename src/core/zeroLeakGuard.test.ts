/// <reference types="vite/client" />
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClone, removeClone, run, runGuard, write, type Clone } from './zeroLeakGuardHarness';

let clone: Clone = { root: '', remote: '', config: '' };

// Built dynamically so this test file does not trigger the guard it verifies.
const PRIVATE_EMAIL = ['dev', '@', 'null', '.local'].join('');
const PRIVATE_HOST = ['nas', '.lan'].join('');

beforeEach(() => {
  clone = createClone();
});

afterEach(() => {
  removeClone(clone);
});

const git = (...args: string[]) => run(clone, 'git', args);

describe('zero-leak guard --history scope (#60)', () => {
  it('ignores stale unpublished local branches', () => {
    git('checkout', '-q', '-b', 'stale-local');
    write(clone, 'scratch.txt', `host ${PRIVATE_HOST}\n`);
    git('add', 'scratch.txt');
    git('commit', '-q', '-m', `chore: local only ${PRIVATE_EMAIL}`);
    git('checkout', '-q', 'main');

    const result = runGuard(clone, '--history');
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain('[ZERO-LEAK-GUARD] PASS');
  });

  it('catches leaks on HEAD even when not pushed', () => {
    write(clone, 'leak.txt', `host ${PRIVATE_HOST}\n`);
    git('add', 'leak.txt');
    git('commit', '-q', '-m', 'chore: leak on head');

    const result = runGuard(clone, '--history');
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('private-domain');
  });

  it('catches leaks on a published remote branch', () => {
    git('checkout', '-q', '-b', 'published-leak');
    write(clone, 'remote-leak.txt', `host ${PRIVATE_HOST}\n`);
    git('add', 'remote-leak.txt');
    git('commit', '-q', '-m', 'chore: published leak');
    git('push', '-q', '-u', 'origin', 'published-leak');
    git('checkout', '-q', 'main');

    const result = runGuard(clone, '--history');
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('private-domain');
  });

  it('catches leaks on an extra ref passed via --history-ref', () => {
    git('checkout', '-q', '-b', 'push-target');
    write(clone, 'target-leak.txt', `host ${PRIVATE_HOST}\n`);
    git('add', 'target-leak.txt');
    git('commit', '-q', '-m', 'chore: leak on push target');
    const sha = git('rev-parse', 'HEAD').stdout.trim();
    git('checkout', '-q', 'main');

    const result = runGuard(clone, '--history', '--history-ref', sha);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('private-domain');
  });
});

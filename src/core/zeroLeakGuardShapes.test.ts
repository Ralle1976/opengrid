/// <reference types="vite/client" />
/**
 * The shapes a credential takes in a config file, a compose file or a workflow (#124), and the
 * text of the repository that no rule may flag.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClone, removeClone, run, runGuard, write, type Clone } from './zeroLeakGuardHarness';

let clone: Clone = { root: '', remote: '', config: '' };

// The samples are put together from parts, so that this file does not trip the guard it verifies.
const SECRET_SHAPES = [
  {
    rule: 'secret-assign',
    sample: ['pass', 'word = "', 'sample-sample-sample-sample', '"'].join(''),
  },
  {
    rule: 'secret-assign',
    sample: ['PASS', 'WORD=sample_sample_sample_sample'].join(''),
  },
  {
    rule: 'secret-assign',
    sample: ['db_pass', 'word: "', 'SampleSampleSample12', '"'].join(''),
  },
  {
    rule: 'secret-assign',
    sample: ['client', '_secret = "', 'abcdefghijklmnopqrst', '"'].join(''),
  },
  {
    rule: 'secret-assign',
    sample: ['bear', 'er: ', 'eyJhbGciOiJIUzI1NiJ9', '.eyJzdWIiOiIxMjM0NTY3ODkw'].join(''),
  },
  {
    rule: 'secret-jwt',
    sample: ['eyJ', 'hbGciOiJIUzI1NiJ9', '.', 'eyJ', 'zdWIiOiIxMjM0NTY3ODkw', '.'].join(''),
  },
  {
    rule: 'secret-npm-token',
    sample: ['npm_', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].join(''),
  },
  {
    rule: 'secret-gitlab-token',
    sample: ['glpat-', 'ABCDEFGHIJKLMNOPQRST'].join(''),
  },
  {
    rule: 'secret-google-api-key',
    sample: ['AIza', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ012345678'].join(''),
  },
  {
    rule: 'private-domain',
    sample: ['server1.', 'intranet'].join(''),
  },
  {
    rule: 'private-domain',
    sample: ['db.', 'private'].join(''),
  },
  {
    rule: 'private-domain',
    sample: ['host.', 'corp'].join(''),
  },
];

// The text of the repository itself that no rule may flag: a field of a file format, the paths
// of the test files and a path of an ordinary pipeline.
const HARMLESS_LINES = [
  ['export const ZIP_FLAGS = { pass', 'word: 0x0001, described: 0x0008 };'].join(''),
  ['expect(sanitizeProtection({ enabled: false, pass', "word: 'no' })).toBeUndefined();"].join(''),
  ['const pass', 'word = zipArchive([{ ...deflatedPart(SHEET, KIB) }]);'].join(''),
  ["'protection.dialog.pass", "word': 'Password (optional)'"].join(''),
  'App.privacy.test.tsx and src/core/acceptanceCoverage.test.ts',
  'time 12:30, ratio 3:4, version 10.2.3 and 8.8.8.8',
];

beforeEach(() => {
  clone = createClone();
});

afterEach(() => {
  removeClone(clone);
});

describe('zero-leak guard --the shapes a credential takes (#124)', () => {
  it.each(SECRET_SHAPES)('catches $rule', ({ rule, sample }) => {
    write(clone, 'leak.txt', `${sample}\n`);
    const result = runGuard(clone, '--worktree');
    expect(result.status, result.stdout + result.stderr).not.toBe(0);
    expect(result.stderr).toContain(rule);
  });

  it('leaves the harmless text of the repository alone', () => {
    write(clone, 'harmless.txt', `${HARMLESS_LINES.join('\n')}\n`);
    const result = runGuard(clone, '--worktree');
    expect(result.status, result.stdout + result.stderr).toBe(0);
  });

  it('catches a shape in the message of a commit as well', () => {
    write(clone, 'commit-message.txt', `${SECRET_SHAPES[0].sample}\n`);
    const result = run(clone, process.execPath, [
      'scripts/zero-leak-guard.mjs',
      '--commit-msg',
      'commit-message.txt',
    ]);
    expect(result.status, result.stdout + result.stderr).not.toBe(0);
    expect(result.stderr).toContain('secret-assign');
  });
});

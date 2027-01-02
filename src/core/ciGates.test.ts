/// <reference types="vite/client" />
/**
 * The gates of the repository around the code: the workflows, the dependabot configuration and
 * the watch of the dependency that is not on the registry (#123, #125).
 */
import { describe, expect, it } from 'vitest';
import ciWorkflow from '../../.github/workflows/ci.yml?raw';
import dependabot from '../../.github/dependabot.yml?raw';
import hygieneWorkflow from '../../.github/workflows/zero-leak-hygiene.yml?raw';
import watchWorkflow from '../../.github/workflows/dependency-watch.yml?raw';

// A checkout on Windows ends the lines of a file with a carriage return, and the lines of a
// file written on another platform do not; the answers are the same either way.
const lines = (text: string): string => text.replace(/\r\n/g, '\n');

describe('the workflows of the repository (sec-key:ci)', () => {
  const workflows = [
    { name: 'CI', text: lines(ciWorkflow) },
    { name: 'Zero-Leak Hygiene', text: lines(hygieneWorkflow) },
  ];

  it.each(workflows)('$name runs on a schedule and by hand', ({ text }) => {
    // GitHub honours a skip marker in the message of a push and of a pull request, so the
    // gates of such a push are run by the schedule instead - and never by a marker.
    expect(text).toMatch(/^\s*schedule:$/m);
    expect(text).toMatch(/^\s*workflow_dispatch:$/m);
  });

  it.each(workflows)('$name leaves the token of the job out of the checkout', ({ text }) => {
    // The steps below run the code of the repository; a credential in `.git/config` would
    // travel with them.
    expect(text).toContain('persist-credentials: false');
    expect(text).not.toContain('persist-credentials: true');
  });

  it('keeps the permission of the job at reading', () => {
    for (const { text } of workflows) {
      expect(text).toMatch(/^permissions:\n {2}contents: read$/m);
    }
  });

  it('names the jobs the required status checks are named after', () => {
    // GitHub reports a job under its id, so these are the two names a branch protection of
    // `main` asks for: `ci` and `hygiene`.
    expect(ciWorkflow).toMatch(/^\s{2}ci:$/m);
    expect(hygieneWorkflow).toMatch(/^\s{2}hygiene:$/m);
  });
});

describe('the dependencies of the repository (sec-key:dependencies)', () => {
  it('watches the tree of the bundle and the actions', () => {
    expect(lines(dependabot)).toContain('package-ecosystem: npm');
    expect(lines(dependabot)).toContain('package-ecosystem: github-actions');
  });

  it('leaves the dependency that is not on the registry to the watch of the vendor', () => {
    // Dependabot pulls versions from the registry, and this one is a tarball on the host of
    // the vendor; a version of it cannot be pulled from there.
    expect(lines(dependabot)).toContain('dependency-name: "xlsx"');
  });

  it('audits the bundle and the toolchain in the build', () => {
    // The advisory of a package that ships stops the build, and the one of a package that
    // only the toolchain uses stops it as well.
    expect(lines(ciWorkflow)).toContain('npm audit --omit=dev --audit-level=high');
    expect(lines(ciWorkflow)).toContain('npm audit --audit-level=low');
  });

  it('watches the dependency that is not on the registry once a week', () => {
    expect(lines(watchWorkflow)).toMatch(/^\s*schedule:$/m);
    expect(lines(watchWorkflow)).toContain('node scripts/sheetjs-version-check.mjs');
  });
});

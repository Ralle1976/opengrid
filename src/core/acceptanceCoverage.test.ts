/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import acceptanceDoc from '../../docs/ACCEPTANCE_TESTS.md?raw';
// A glob leaves out dot directories, so the files of the workflows and of the dependabot
// configuration are imported on their own.
import ciWorkflow from '../../.github/workflows/ci.yml?raw';
import dependabotConfig from '../../.github/dependabot.yml?raw';
import hygieneWorkflow from '../../.github/workflows/zero-leak-hygiene.yml?raw';
import watchWorkflow from '../../.github/workflows/dependency-watch.yml?raw';
import deployTemplate from '../../deploy/nginx.conf?raw';
import selfSource from './acceptanceCoverage.test.ts?raw';

import { AT_TRACEABILITY } from './acceptanceEvidence';

const srcModules = import.meta.glob<string>('/src/**/*.{ts,tsx,css}', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const scriptModules = import.meta.glob<string>('/scripts/**/*.mjs', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const CI_WORKFLOW = '/.github/workflows/ci.yml';
const pkgModules = import.meta.glob<string>('/package.json', {
  query: '?raw',
  import: 'default',
  eager: true,
});

function parseAcceptanceIds(markdown: string): string[] {
  const ids = new Set<string>();
  const regex = /\*\*(AT-\d+)\b/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    ids.add(match[1]);
  }
  return Array.from(ids).sort();
}

describe('Acceptance Tests Traceability (docs/ACCEPTANCE_TESTS.md)', () => {
  const docIds = parseAcceptanceIds(acceptanceDoc);
  // A known property after a spread drops the index signature, so the type is spelled out.
  const allEvidence: Record<string, string> = {
    ...srcModules,
    ...scriptModules,
    ...pkgModules,
    [CI_WORKFLOW]: ciWorkflow,
    '/.github/workflows/zero-leak-hygiene.yml': hygieneWorkflow,
    '/.github/workflows/dependency-watch.yml': watchWorkflow,
    '/.github/dependabot.yml': dependabotConfig,
    '/deploy/nginx.conf': deployTemplate,
    '/src/core/acceptanceCoverage.test.ts': selfSource,
  };

  it('covers 100% of AT-* criteria defined in docs/ACCEPTANCE_TESTS.md', () => {
    expect(docIds.length).toBeGreaterThanOrEqual(14);
    for (const id of docIds) {
      const entry = AT_TRACEABILITY[id];
      expect(entry, `Missing traceability entry for ${id}`).toBeDefined();
      for (const filePath of entry.evidence) {
        const content = allEvidence[filePath];
        expect(content, `Evidence file missing for ${id}: ${filePath}`).toBeTruthy();
        for (const marker of entry.markers?.[filePath] ?? []) {
          const matched = typeof marker === 'string' ? content.includes(marker) : marker.test(content);
          expect(matched, `Evidence marker "${marker}" missing in ${filePath} for ${id}`).toBe(true);
        }
      }
      for (const markedPath of Object.keys(entry.markers ?? {})) {
        expect(entry.evidence, `Marker path ${markedPath} not in evidence for ${id}`).toContain(markedPath);
      }
    }

    for (const tracedId of Object.keys(AT_TRACEABILITY)) {
      expect(docIds, `Stale traceability entry ${tracedId} not in docs/ACCEPTANCE_TESTS.md`).toContain(
        tracedId
      );
    }
  });

  it('AT-28: the CI workflow builds, tests and scans, and never deploys, tags or publishes', () => {
    const workflow = ciWorkflow.replace(/\r\n/g, '\n');
    expect(workflow).toMatch(/^permissions:\n {2}contents: read$/m);
    expect(workflow).toContain('fetch-depth: 0');
    // A comment may say what the workflow leaves out; a step may not do it, and a command that
    // only a comment names does not count as run.
    const instructions = workflow
      .split('\n')
      .map((line) => line.replace(/\s#.*$/, ''))
      .join('\n');
    for (const step of [
      'npm ci',
      'npm run build',
      'npm test',
      'npm run docs:check-drift',
      'npm run docs:check-wiki',
      'npm run hygiene',
      'npm run dco',
    ]) {
      expect(instructions, `CI workflow lacks "${step}"`).toContain(step);
    }
    expect(instructions).not.toMatch(/deploy|publish|release|secrets\./i);
    expect(instructions).not.toMatch(/^\s*tags?:/m);
    // The sign-off gate runs as a step of its own: a comment that names it does not run it.
    const steps = workflow.split('\n').map((line) => line.replace(/#.*$/, '').trim());
    expect(steps).toContain('run: npm run dco');
  });

  it('AT-14: performs zero external network calls in runtime source code', () => {
    const forbiddenPatterns = [/\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\bnew\s+WebSocket\s*\(/];

    for (const [filePath, content] of Object.entries(srcModules)) {
      if (/\.test\.(ts|tsx)$/.test(filePath)) continue;
      for (const pattern of forbiddenPatterns) {
        expect(pattern.test(content), `Forbidden network call ${pattern} in ${filePath}`).toBe(
          false
        );
      }
    }
  });
});

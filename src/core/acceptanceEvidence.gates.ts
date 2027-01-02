/**
 * The evidence of the release gates of docs/ACCEPTANCE_TESTS.md: AT-25 to AT-28, AT-31, AT-85
 * and AT-86. The parts are joined in acceptanceEvidence.ts.
 */
import type { AcceptanceEntry } from './acceptanceEvidence';

export const GATE_EVIDENCE: Record<string, AcceptanceEntry> = {
  'AT-25': {
    evidence: [
      '/scripts/buyer-veto.mjs',
      '/scripts/lib/harness.mjs',
      '/scripts/lib/gridObjections.mjs',
      '/scripts/lib/fileObjections.mjs',
      '/scripts/lib/sortObjections.mjs',
      '/scripts/lib/keyboardObjections.mjs',
      '/scripts/lib/pasteSpecialObjections.mjs',
      '/scripts/lib/hiddenObjections.mjs',
      '/scripts/lib/hiddenChordObjections.mjs',
      '/scripts/lib/currencyObjections.mjs',
      '/scripts/lib/sortAcrossObjections.mjs',
      '/scripts/lib/namesObjections.mjs',
      '/scripts/lib/namesFileObjections.mjs',
      '/scripts/lib/namesFiles.mjs',
      '/scripts/lib/reference.mjs',
    ],
    description: 'Buyer veto gate: fifteen objections decided in a real browser',
  },
  'AT-26': {
    evidence: [
      '/scripts/visual-proof.mjs',
      '/scripts/lib/sortProof.mjs',
      '/scripts/lib/sortAcrossProof.mjs',
      '/scripts/lib/namesProof.mjs',
    ],
    description: 'Rendered proof: desktop and mobile screenshots, no page error or overflow',
  },
  'AT-27': {
    evidence: ['/scripts/zero-leak-guard.mjs'],
    description: 'Zero-leak guard tests every rule before it scans',
  },
  'AT-31': {
    evidence: [
      '/src/engine/freezePanes.ts',
      '/src/engine/freezePanes.test.ts',
      '/src/engine/colAutoFit.ts',
      '/src/engine/colAutoFit.test.ts',
      '/src/engine/workbookFreeze.test.ts',
      '/src/App.freeze.test.tsx',
      '/src/engine/gridGeometry.test.ts',
    ],
    description: 'Freeze panes (row, column, up to selection) and column auto-fit',
  },
  'AT-28': {
    evidence: ['/.github/workflows/ci.yml', '/scripts/wiki-sync.mjs', '/src/core/wikiSync.test.ts'],
    markers: {
      '/.github/workflows/ci.yml': ['credential.https://github.com.helper'],
      '/src/core/wikiSync.test.ts': ['(#65)', '(#73)'],
      '/scripts/wiki-sync.mjs': ['npm run docs:publish-wiki'],
    },
    description: 'CI workflow: build, test, drift gate, wiki check, hygiene and DCO; no deploy, tag or publish',
  },
  'AT-85': {
    evidence: ['/scripts/dco-check.mjs', '/.github/workflows/ci.yml', '/src/core/dcoCheck.test.ts'],
    description: 'DCO sign-off gate: commit-msg hook, pre-push, npm run dco and CI refuse an unsigned commit',
  },
  'AT-86': {
    evidence: [
      '/deploy/nginx.conf',
      '/.github/workflows/ci.yml',
      '/.github/workflows/zero-leak-hygiene.yml',
      '/.github/workflows/dependency-watch.yml',
      '/.github/dependabot.yml',
      '/scripts/sheetjs-version-check.mjs',
      '/src/core/cspPolicy.test.ts',
      '/src/core/ciGates.test.ts',
      '/src/core/sheetjsVersion.test.ts',
    ],
    markers: {
      '/deploy/nginx.conf': ['Strict-Transport-Security', 'return 301 https://', 'location ~ /\\. {'],
      '/.github/workflows/ci.yml': [
        'npm audit --omit=dev --audit-level=high',
        'persist-credentials: false',
      ],
      '/.github/dependabot.yml': ['package-ecosystem: npm'],
      '/scripts/sheetjs-version-check.mjs': ['versionInTarball'],
      '/src/core/cspPolicy.test.ts': ['(sec-key:deploy-transport)'],
      '/src/core/ciGates.test.ts': ['(sec-key:ci)'],
    },
    description: 'Deployment template and the gates of the repository: transport, audit, schedule',
  },
};

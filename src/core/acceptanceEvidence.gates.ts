/**
 * The evidence of the release gates of docs/ACCEPTANCE_TESTS.md: AT-25 to AT-28, AT-31 and
 * AT-85. The parts are joined in acceptanceEvidence.ts.
 */
export const GATE_EVIDENCE: Record<string, { evidence: string[]; description: string }> = {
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
    evidence: ['/scripts/zero-leak-guard.mjs', '/src/core/historyGates.test.ts'],
    description: 'Zero-leak guard tests every rule before it scans, and reads the history that is published',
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
    evidence: ['/.github/workflows/ci.yml'],
    description: 'CI workflow: build, test, drift gate, hygiene and DCO; no deploy, tag or publish',
  },
  'AT-85': {
    evidence: [
      '/scripts/dco-check.mjs',
      '/.github/workflows/ci.yml',
      '/src/core/dcoCheck.test.ts',
      '/src/core/historyGates.test.ts',
    ],
    description: 'DCO sign-off gate: commit-msg hook, pre-push, npm run dco and CI refuse an unsigned commit',
  },
};

/**
 * The evidence of AT-01 to AT-24 of docs/ACCEPTANCE_TESTS.md: the formula engine, the files,
 * the chrome, the hygiene and the data safety. The parts are joined in acceptanceEvidence.ts.
 */
import type { AcceptanceEntry } from './acceptanceEvidence';

export const BASE_EVIDENCE: Record<string, AcceptanceEntry> = {
  'AT-01': {
    evidence: ['/src/engine/workbookEngine.test.ts'],
    description: 'Basic Arithmetic & Aggregation (=SUM(A1:A3))',
  },
  'AT-02': {
    evidence: ['/src/engine/workbookEngine.test.ts'],
    description: 'Dependency Recalculation on cell update',
  },
  'AT-03': {
    evidence: ['/src/engine/workbookEngine.test.ts'],
    description: 'Cross-Sheet References (=Summary!B2 + 5)',
  },
  'AT-04': {
    evidence: ['/src/engine/workbookEngine.test.ts'],
    description: 'Error Propagation (#DIV/0!) without crashing',
  },
  'AT-05': {
    evidence: ['/src/engine/workbookEngine.test.ts'],
    description: 'CSV Round-Trip export and re-import',
  },
  'AT-06': {
    evidence: ['/src/engine/workbookEngine.test.ts'],
    description: 'XLSX multi-sheet Round-Trip export and re-import',
  },
  'AT-07': {
    evidence: ['/src/App.test.tsx', '/src/components/SuiteModal.test.tsx'],
    description: 'Keyboard Navigation, TSV Copy/Paste, and Modal Focus-Trap',
  },
  'AT-08': {
    evidence: ['/src/engine/workbookEngine.test.ts', '/src/App.test.tsx'],
    description: 'Formatting (Currency, Percent, Bold/Align, tabular-nums)',
  },
  'AT-09': {
    evidence: ['/scripts/visual-proof.mjs', '/scripts/buyer-veto.mjs', '/src/core/contrast.test.ts'],
    description: 'Responsive craft from 320 px to 1440 px & >= 4.5:1 WCAG Contrast',
  },
  'AT-10': {
    evidence: ['/scripts/zero-leak-guard.mjs'],
    description: 'Zero-Leak Hygiene Gate (--worktree --history)',
  },
  'AT-11': {
    evidence: ['/package.json'],
    description: 'Production Build (tsc -b && vite build) and Vitest suite',
  },
  'AT-12': {
    evidence: ['/src/App.test.tsx', '/src/components/SuiteChrome.test.tsx'],
    description: 'Find & Replace in active sheet with undo support',
  },
  'AT-13': {
    evidence: ['/src/App.test.tsx'],
    description: 'Selection Chart Summary SVG sparkline & bar mode',
  },
  'AT-14': {
    evidence: ['/src/App.tsx', '/src/engine/io/index.ts', '/src/core/authSurface.test.ts'],
    markers: {
      '/src/core/authSurface.test.ts': ['connect-src', 'sendBeacon'],
    },
    description: 'Offline-Private Guarantee (zero external network calls)',
  },
  'AT-15': {
    evidence: [
      '/src/components/SuiteTopBar.tsx',
      '/src/components/SuiteFindBar.tsx',
      '/src/components/SuiteModal.tsx',
      '/src/components/SuiteChrome.test.tsx',
      '/src/components/SuiteModal.test.tsx',
    ],
    description: 'Shared Suite Chrome (<SuiteTopBar>, <SuiteFindBar>, <SuiteModal>)',
  },
  'AT-16': {
    evidence: ['/src/engine/io/importLimits.test.ts', '/src/engine/limits.ts'],
    description: 'Import limits refuse oversized files and sheets before anything hangs',
  },
  'AT-17': {
    evidence: [
      '/src/engine/io/importGuard.test.ts',
      '/src/engine/workbookIntegrity.test.ts',
      '/src/App.integrity.test.tsx',
    ],
    description: 'A refused or failed import leaves the open workbook untouched (K2, K3)',
  },
  'AT-18': {
    evidence: [
      '/src/engine/io/importGuard.test.ts',
      '/src/engine/io/textShape.test.ts',
      '/src/engine/io/legacyFormats.test.ts',
      '/src/App.integrity.test.tsx',
      '/src/engine/io/textLocale.ts',
      '/src/engine/io/textLocale.test.ts',
      '/src/engine/io/csv.locale.test.ts',
    ],
    markers: {
      '/src/engine/io/textLocale.test.ts': ['(#64)', '(#72)'],
      '/src/engine/io/csv.locale.test.ts': ['(#72)'],
    },
    description: 'Delimited text is read by its bytes and in the language it writes in; SYLK, DIF, RTF and SocialCalc are refused',
  },
  'AT-19': {
    evidence: ['/src/engine/io/csv.test.ts', '/src/engine/io/csv.ts', '/scripts/lib/fileProof.mjs'],
    markers: {
      '/src/engine/io/csv.test.ts': ['(#63)'],
      '/scripts/lib/fileProof.mjs': ['One-column CSV came back split into a second column'],
    },
    description: 'CSV export neutralises text that a spreadsheet would run as a formula (K6), and quotes a field that holds a separator candidate',
  },
  'AT-20': {
    evidence: ['/src/engine/io/export.test.ts', '/src/engine/io/xml.test.ts'],
    description: 'ODS columns, styles and widths stay intact; entities are decoded once (K9, K10, M1)',
  },
  'AT-21': {
    evidence: [
      '/src/engine/sheetNames.test.ts',
      '/src/engine/workbookSheetNames.test.ts',
      '/src/engine/io/export.test.ts',
    ],
    description: 'Sheet names are valid and unique on rename, import and export (K7, K8)',
  },
  'AT-22': {
    evidence: ['/src/engine/workbookIntegrity.test.ts', '/src/App.integrity.test.tsx'],
    description: 'Sheet dimensions follow the data instead of cutting it off (K5)',
  },
  'AT-23': {
    evidence: ['/src/App.integrity.test.tsx', '/src/hooks/sessionRestore.ts'],
    description: 'A saved session that cannot be read opens a clean blank workbook with a notice',
  },
  'AT-24': {
    evidence: ['/src/engine/io/export.ts', '/src/engine/io/export.test.ts'],
    description: 'Exported formulas carry their result in xlsx and ods',
  },
};

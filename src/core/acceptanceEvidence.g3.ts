/**
 * Where the G3 conditional formatting parity & multi-sheet cross-reference stress criteria
 * of docs/ACCEPTANCE_TESTS.md (AT-70 to AT-72) are proven.
 */
export const G3_EVIDENCE: Record<string, { evidence: string[]; description: string }> = {
  'AT-70': {
    evidence: [
      '/src/engine/conditionalFormat.ts',
      '/src/engine/conditionalStats.ts',
      '/src/engine/conditionalFormat.test.ts',
      '/src/engine/io/xlsxFeatures.ts',
      '/src/engine/io/xlsxFeaturesRead.ts',
      '/src/engine/io/odsFeatures.ts',
      '/src/engine/io/odsFeaturesRead.ts',
      '/src/engine/io/featuresRoundtrip.test.ts',
      '/src/engine/io/featuresFilter.test.ts',
      '/src/engine/io/featuresRules.test.ts',
      '/src/engine/io/featuresRead.test.ts',
      '/src/components/ConditionalFormatFields.tsx',
      '/src/components/ConditionalFormatPanel.tsx',
      '/src/components/ConditionalRuleList.tsx',
      '/src/components/GridBody.tsx',
      '/src/components/GridCell.tsx',
      '/src/App.condFormatG3.test.tsx',
    ],
    description:
      'Conditional formatting parity with between, starts/ends, duplicate/unique, 2-color scale, inline data bars, Undo/Redo, and .xlsx/.ods roundtrip.',
  },
  'AT-71': {
    evidence: [
      '/src/engine/workbook.ts',
      '/src/engine/engineSheets.ts',
      '/src/engine/workbookLoad.ts',
      '/src/engine/io/ruleLiteral.ts',
      '/src/engine/multiSheetStress.test.ts',
      '/src/App.condFormatG3.test.tsx',
    ],
    description:
      'Multi-sheet cross-reference formulas (SUM, VLOOKUP, INDEX/MATCH) and cross-sheet formula conditional formatting with live updates, rename tracking, and .xlsx roundtrip.',
  },
  'AT-72': {
    evidence: [
      '/scripts/visual-proof.mjs',
      '/scripts/buyer-veto.mjs',
      '/scripts/lib/conditionalG3Proof.mjs',
      '/scripts/lib/conditionalG3Objections.mjs',
    ],
    description:
      'G3 visual proof and buyer veto refutations (BV-40, BV-41) verify rendered data bars, 2-color scales, rule manager UI, and cross-sheet recalculation across desktop and phone viewports.',
  },
};

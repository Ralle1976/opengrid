/**
 * Where the Wave G5.2 — Formula Audit & Multi-Sheet Workbook Search criteria of docs/ACCEPTANCE_TESTS.md are proven.
 */
export const G5_EVIDENCE: Record<string, { evidence: string[]; description: string }> = {
  'AT-82': {
    evidence: [
      '/src/types/formulaAudit.ts',
      '/src/engine/formulaAudit.ts',
      '/src/engine/formulaAudit.test.ts',
      '/src/engine/workbook.ts',
      '/src/hooks/useFormulaAudit.ts',
      '/src/components/FormulaAuditPanel.tsx',
      '/src/components/FormulaAuditPanel.test.tsx',
      '/src/components/GridCell.tsx',
      '/src/components/GridBody.tsx',
      '/src/components/gridExtras.ts',
      '/src/components/ribbon/FormulasTab.tsx',
      '/src/App.formulaAudit.test.tsx',
    ],
    description:
      'Formula Auditing & Precedent/Dependent Graph: cycle-safe cross-sheet precedent and dependent traversal, non-color-only grid cell badges and borders, clickable cross-sheet jumps, Escape/Close focus restoration, and Ribbon Formulas -> Formula Auditing controls.',
  },
  'AT-83': {
    evidence: [
      '/src/engine/formulaAudit.ts',
      '/src/engine/formulaAudit.test.ts',
      '/src/components/FormulaAuditPanel.tsx',
      '/src/components/FormulaAuditPanel.test.tsx',
      '/src/i18n/catalogues/en/formulaAudit.ts',
      '/src/i18n/catalogues/de/formulaAudit.ts',
      '/src/i18n/parity.test.ts',
      '/src/App.formulaAudit.test.tsx',
    ],
    description:
      'Formula Error Diagnostics: workbook-wide error scan for #REF!, #DIV/0!, #VALUE!, #NAME?, #CYCLE!, #N/A, #NUM!, #NULL! with localized DE/EN explanations, fix hints, non-color-only icon+glyph+code badges, and quick cell jumps.',
  },
  'AT-84': {
    evidence: [
      '/src/engine/workbookSearch.ts',
      '/src/engine/workbookSearch.test.ts',
      '/src/hooks/useFindReplace.ts',
      '/src/components/SuiteFindBar.tsx',
      '/src/components/FindReplaceBar.tsx',
      '/src/core/commands/data.ts',
      '/src/hooks/useWorkbookCommands.ts',
      '/src/App.formulaAudit.test.tsx',
    ],
    description:
      'Multi-Sheet Workbook Search: Sheet/Workbook scope and fx formula/name toggles searching display values, canonical and localized DE formulas, and defined names across all sheets while skipping hidden/filtered rows and chunking large grids cleanly.',
  },
};

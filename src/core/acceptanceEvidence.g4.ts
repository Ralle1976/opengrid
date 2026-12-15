/**
 * Where the Wave G4 — Excel Pro Parity criteria of docs/ACCEPTANCE_TESTS.md are proven.
 */
export const G4_EVIDENCE: Record<string, { evidence: string[]; description: string }> = {
  'AT-74': {
    evidence: [
      '/src/engine/validation.ts',
      '/src/engine/validation.test.ts',
      '/src/engine/io/xlsxValidation.ts',
      '/src/engine/io/odsValidation.ts',
      '/src/engine/io/validationFormat.ts',
      '/src/components/ValidationDialog.tsx',
      '/src/components/ValidationRuleEditor.tsx',
      '/src/components/ValidationListSourcePicker.tsx',
      '/src/hooks/useValidationDialog.ts',
      '/src/components/GridCell.tsx',
      '/src/components/FormulaBar.tsx',
      '/src/components/gridKeyboard.ts',
      '/src/components/GridContextMenu.tsx',
      '/src/components/WorkbenchDialogs.tsx',
      '/src/hooks/useWorkbookController.ts',
      '/src/engine/io/featuresRoundtrip.test.ts',
    ],
    description:
      'Data Validation & In-Cell Dropdowns: list (comma-separated or sheet range), whole number, decimal, date, text length; operators between/notBetween/equal/notEqual/greater/less/greaterOrEqual/lessOrEqual; input prompt and error alert (stop/warning/info); interactive dropdown arrow + Alt+Down; validation on commit with stop blocking; Undo/Redo + session persistence + .xlsx <dataValidations> / .ods table:content-validation round-trip.',
  },
'AT-75': {
    evidence: [
      '/src/engine/comments.ts',
      '/src/engine/comments.test.ts',
      '/src/engine/io/xlsxComments.ts',
      '/src/engine/io/odsComments.ts',
      '/src/components/CommentPopover.tsx',
      '/src/components/CommentsDrawer.tsx',
      '/src/hooks/useCommentDrawer.ts',
      '/src/components/GridCell.tsx',
      '/src/components/GridContextMenu.tsx',
      '/src/components/WorkbenchDialogs.tsx',
      '/src/hooks/useWorkbookController.ts',
      '/src/engine/io/featuresRoundtrip.test.ts',
    ],
    description:
      'Cell Comments / Notes: red corner triangle indicator, hover/click preview via CommentPopover, add/edit/delete via context menu / Review ribbon / Shift+F2, CommentsDrawer overview, Undo/Redo, .xlsx xl/comments*.xml & .ods office:annotation round-trip.',
  },
'AT-76': {
    evidence: [
      '/src/engine/hyperlinks.ts',
      '/src/engine/hyperlinks.test.ts',
      '/src/engine/io/xlsxHyperlinks.ts',
      '/src/engine/io/odsHyperlinks.ts',
      '/src/components/HyperlinkDialog.tsx',
      '/src/hooks/useHyperlinkDialog.ts',
      '/src/components/GridCell.tsx',
      '/src/components/GridContextMenu.tsx',
      '/src/components/WorkbenchDialogs.tsx',
      '/src/hooks/useWorkbookController.ts',
      '/src/components/gridKeyboard.ts',
      '/src/engine/io/featuresRoundtrip.test.ts',
    ],
    description:
      'Cell Hyperlinks: insert/edit/remove via Ctrl+Shift+K / Insert ribbon / context menu; strict https://, http://, mailto: URLs (rejecting javascript:/data:/vbscript:) and internal sheet/cell jumps (#Summary!A1); clickable link interaction; .xlsx relationships+hyperlinks & .ods xlink:href round-trip.',
  },
'AT-77': {
    evidence: [
      '/src/engine/dataTools.ts',
      '/src/engine/dataTools.test.ts',
      '/src/engine/goalSeek.ts',
      '/src/engine/goalSeek.test.ts',
      '/src/components/DataToolsDialogs.tsx',
      '/src/components/RemoveDuplicatesDialog.tsx',
      '/src/components/TextToColumnsDialog.tsx',
      '/src/components/GoalSeekDialog.tsx',
      '/src/components/FormatDepthDialog.tsx',
      '/src/hooks/useDataToolsDialogs.ts',
      '/src/components/GridContextMenu.tsx',
      '/src/components/WorkbenchDialogs.tsx',
      '/src/hooks/useWorkbookController.ts',
    ],
    description:
      'Data Tools Pro, Goal Seek & Formatting Depth: Remove Duplicates (column checkboxes, header toggle, summary notice, 1-step Undo); Text to Columns (comma/semicolon/tab/space/custom delimiter with live preview, splits into adjacent columns, 1-step Undo); Goal Seek (Set cell, To value, By changing cell — iterative bisection/secant solver over HyperFormula with convergence tolerance + max iterations + clear failure message + 1-step Undo); Formatting Depth (Underline, Strikethrough, Vertical alignment top/middle/bottom, Scientific 0.00E+00 & Accounting number format presets, persisted in .xlsx/.ods + Undo).',
  },
'AT-78': {
    evidence: [
      '/src/engine/protection.ts',
      '/src/engine/protection.test.ts',
      '/src/engine/io/xlsxProtection.ts',
      '/src/engine/io/odsProtection.ts',
      '/src/components/SheetProtectionDialog.tsx',
      '/src/hooks/useSheetProtection.ts',
      '/src/components/GridCell.tsx',
      '/src/components/GridContextMenu.tsx',
      '/src/components/WorkbenchDialogs.tsx',
      '/src/hooks/useWorkbookController.ts',
      '/src/engine/engineWrites.ts',
    ],
    description:
      'Sheet Protection: toggle protection (per-cell locked flag default true, unlocked cells editable, protected edit shows clear localized notice), .xlsx <sheetProtection> & .ods table:protected round-trip.',
  },
  'AT-79': {
    evidence: [
      '/src/components/useVirtualGrid.ts',
      '/src/components/SpreadsheetGrid.tsx',
      '/src/components/GridBody.tsx',
      '/src/components/GridRowHead.tsx',
      '/src/components/GridColumnHeads.tsx',
      '/src/components/useFrozenBand.ts',
      '/src/components/mergeLayout.ts',
      '/src/components/gridKeyboard.ts',
    ],
    description:
      'Grid Viewport Virtualization: lightweight row/column viewport windowing with overscan in SpreadsheetGrid so large sheets (2000+ rows) render only visible rows + overscan smoothly without breaking keyboard jumps, freeze panes, merged cells, or Playwright proofs.',
  },
  'AT-80': {
    evidence: [
      '/src/i18n/catalogues/en/validation.ts',
      '/src/i18n/catalogues/de/validation.ts',
      '/src/i18n/catalogues/en/comments.ts',
      '/src/i18n/catalogues/de/comments.ts',
      '/src/i18n/catalogues/en/hyperlinks.ts',
      '/src/i18n/catalogues/de/hyperlinks.ts',
      '/src/i18n/catalogues/en/dataTools.ts',
      '/src/i18n/catalogues/de/dataTools.ts',
      '/src/i18n/catalogues/en/protection.ts',
      '/src/i18n/catalogues/de/protection.ts',
      '/src/i18n/parity.test.ts',
    ],
    description:
      'Localization: All new UI labels/notices for Wave G4 features fully translated in both EN and DE catalogues; parity test validates key coverage.',
  },
};
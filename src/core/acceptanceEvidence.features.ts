/**
 * The evidence of AT-29 to AT-42 of docs/ACCEPTANCE_TESTS.md: the features the waves added to
 * the sheet. The parts are joined in acceptanceEvidence.ts.
 */
import type { AcceptanceEntry } from './acceptanceEvidence';

export const FEATURE_EVIDENCE: Record<string, AcceptanceEntry> = {
  'AT-29': {
    evidence: [
      '/src/engine/sort.ts',
      '/src/engine/sortOrder.ts',
      '/src/engine/sort.test.ts',
      '/src/engine/workbookSort.test.ts',
      '/src/engine/sortStructure.ts',
      '/src/engine/sortStructure.test.ts',
      '/src/engine/sortReads.test.ts',
      '/src/engine/sortFilter.test.ts',
      '/src/engine/formulaShift.ts',
      '/src/engine/formulaShift.test.ts',
      '/src/hooks/useSortDialog.ts',
      '/src/hooks/sortMessages.ts',
      '/src/hooks/sortMessages.test.ts',
      '/src/components/SortDialog.tsx',
      '/src/App.sort.test.tsx',
      '/src/App.sortDialog.test.tsx',
      '/scripts/lib/sortProof.mjs',
      '/scripts/lib/sortObjections.mjs',
    ],
    description:
      'Data sort by up to three columns with header and total detection, rows that travel whole and one undo',
  },
  'AT-30': {
    evidence: ['/src/engine/structure.ts', '/src/engine/structure.test.ts', '/src/engine/history.test.ts'],
    description: 'Row and column insert and delete with formula rewrite, style shift and limits',
  },
  'AT-32': {
    evidence: [
      '/src/engine/fillSeries.ts',
      '/src/engine/fillSeries.test.ts',
      '/src/engine/fillTranslate.ts',
      '/src/engine/fillSheet.ts',
      '/src/engine/fillSheet.test.ts',
      '/src/App.fill.test.tsx',
      '/scripts/lib/fill.mjs',
      '/scripts/lib/fillProof.mjs',
      '/scripts/lib/fillObjections.mjs',
      '/scripts/lib/fillReachObjections.mjs',
    ],
    description:
      'Auto-fill handle: series, text increments, formula translation, Ctrl+D/R and double-click fill-down, Escape and the merged refusal, proven by BV-19 to BV-25',
  },
  'AT-33': {
    evidence: [
      '/src/engine/borders.ts',
      '/src/engine/borders.test.ts',
      '/src/engine/io/odsInject.ts',
      '/src/engine/io/odsStyles.ts',
      '/src/engine/io/colorStyles.test.ts',
      '/src/components/BorderButtons.tsx',
      '/src/App.border.test.tsx',
    ],
    description: 'Cell borders: all/outer/none on the selection with neighbour collapse and an ods round trip',
  },
  'AT-35': {
    evidence: [
      '/src/engine/io/xlsxStyles.ts',
      '/src/engine/io/xlsxStyleParts.ts',
      '/src/engine/io/xlsxSheetCells.ts',
      '/src/engine/io/xlsxStylesRead.ts',
      '/src/engine/io/xlsxStyles.test.ts',
      '/src/engine/io/export.ts',
      '/src/engine/io/workbookImport.ts',
      '/scripts/lib/fileChecks.mjs',
    ],
    description:
      'XLSX cell styles: fonts, fills, borders, alignment and number formats written into the file and read back',
  },
  'AT-36': {
    evidence: [
      '/src/engine/autofilter.ts',
      '/src/engine/autofilter.test.ts',
      '/src/engine/io/xlsxFeatures.ts',
      '/src/engine/io/xlsxFeaturesRead.ts',
      '/src/engine/io/odsFeatures.ts',
      '/src/engine/io/odsFeaturesRead.ts',
      '/src/engine/io/featuresRead.test.ts',
      '/src/engine/io/featuresRoundtrip.test.ts',
      '/src/engine/io/featuresFilter.test.ts',
      '/src/engine/io/featuresRules.test.ts',
      '/src/engine/io/featuresRead.test.ts',
      '/src/engine/clearRange.ts',
      '/src/engine/workbookFeatures.test.ts',
      '/src/engine/history.test.ts',
      '/src/components/FilterColumnMenu.tsx',
      '/src/App.filter.test.tsx',
      '/src/App.filterList.test.tsx',
    ],
    description:
      'Auto-filter: a value list per column with the rows it hides, through an xlsx and an ods round trip',
  },
  'AT-37': {
    evidence: [
      '/src/engine/conditionalFormat.ts',
      '/src/engine/conditionalStats.ts',
      '/src/engine/conditionalFormat.test.ts',
      '/src/engine/io/xlsxFeatures.ts',
      '/src/engine/io/odsFeatures.ts',
      '/src/engine/io/featuresRoundtrip.test.ts',
      '/src/engine/io/featuresFilter.test.ts',
      '/src/engine/io/featuresRules.test.ts',
      '/src/engine/io/featuresRead.test.ts',
      '/src/engine/workbookFeatures.test.ts',
      '/src/engine/history.test.ts',
      '/src/components/ConditionalFormatPanel.tsx',
      '/src/components/ConditionalFormatFields.tsx',
      '/src/App.condFormat.test.tsx',
      '/src/App.condFormatG3.test.tsx',
    ],
    description:
      'Conditional formatting: value/between/text/duplicate/unique/scale/data-bar rules and cross-sheet thresholds, painted live and through xlsx and ods round trips',
  },
  'AT-34': {
    evidence: [
      '/src/engine/merges.ts',
      '/src/engine/merges.test.ts',
      '/src/engine/io/odsMerges.ts',
      '/src/engine/io/odsStyles.ts',
      '/src/engine/io/workbookImport.ts',
      '/src/engine/io/export.test.ts',
      '/src/engine/history.test.ts',
      '/src/components/FormatToolbar.tsx',
      '/src/App.merge.test.tsx',
    ],
    description: 'Merge cells: one block per selection with covered cells emptied, structure ops moving blocks, and an ods/xlsx round trip',
  },
  'AT-38': {
    evidence: [
      '/src/hooks/useNotice.ts',
      '/src/hooks/useNotice.test.ts',
      '/src/components/NoticeBanner.tsx',
      '/src/components/NoticeBanner.test.tsx',
      '/src/App.sort.test.tsx',
      '/scripts/lib/sortProof.mjs',
      '/src/hooks/fileMessages.ts',
      '/src/hooks/fileMessages.test.ts',
      '/scripts/lib/noticeProof.mjs',
    ],
    markers: {
      '/src/hooks/fileMessages.test.ts': ['(#66)'],
      '/scripts/lib/noticeProof.mjs': ['TALLEST', 'elementFromPoint', 'touchscreen.tap'],
    },
    description: 'Notices: a refused change stays as an alert, work that was done is a status that moves nothing and goes away, and a long one stays inside its banner',
  },
  'AT-39': {
    evidence: [
      '/src/engine/blockEdge.ts',
      '/src/engine/blockEdge.test.ts',
      '/src/components/gridKeyboard.ts',
      '/src/core/commands/index.ts',
      '/src/core/commands/data.ts',
      '/src/core/commands/match.ts',
      '/src/components/NoticeBanner.tsx',
      '/src/components/NoticeBanner.test.tsx',
      '/src/App.blockKeys.test.tsx',
      '/src/App.jump.test.tsx',
      '/src/App.shortcuts.test.tsx',
      '/scripts/lib/keyboardObjections.mjs',
    ],
    description:
      'Keyboard edges & chord: Ctrl+Arrow walks to the edge of data, Ctrl+A takes the block and then the sheet, Ctrl+Alt+S opens sort, and Escape dismisses a message',
  },
  'AT-40': {
    evidence: [
      '/src/engine/currency.ts',
      '/src/engine/dateFormat.ts',
      '/src/engine/dateFormat.test.ts',
      '/src/engine/io/formats.ts',
      '/src/engine/io/odsInject.ts',
      '/src/engine/io/odsStyles.ts',
      '/src/engine/io/formatRoundtrip.test.ts',
      '/src/engine/io/dateRoundtrip.test.ts',
      '/scripts/lib/keyboardObjections.mjs',
    ],
    description:
      'Number formats in a file: a time of the day and the currency of the language of the interface, through an xlsx and an ods round trip',
  },
  'AT-41': {
    evidence: [
      '/src/hooks/useNameBox.ts',
      '/src/components/FormulaBar.tsx',
      '/src/App.nameBox.test.tsx',
    ],
    description:
      'Name Box: the badge beside the formula bar takes an address or a range to go to and refuses what names no cell',
  },
  'AT-42': {
    evidence: [
      '/src/engine/paste.ts',
      '/src/engine/paste.test.ts',
      '/src/engine/formulaTranspose.ts',
      '/src/engine/formulaRefs.ts',
      '/src/hooks/usePasteSpecial.ts',
      '/src/components/PasteSpecialDialog.tsx',
      '/src/components/GridContextMenu.tsx',
      '/src/App.pasteSpecial.test.tsx',
      '/scripts/lib/pasteSpecialProof.mjs',
      '/scripts/lib/pasteSpecialObjections.mjs',
    ],
    description:
      'Paste Special: the values only, the formatting only and the mirror of a copy, with the formulas that travel with it',
  },
};

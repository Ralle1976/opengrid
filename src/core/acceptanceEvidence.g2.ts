/**
 * Where each acceptance criterion of the second wave (G2) of docs/ACCEPTANCE_TESTS.md is
 * proven. The spec ids of docs/G2_BLUEPRINT.md ride along in the document; these are the
 * acceptance ids this wave reserved for them, each entry atomic with its evidence.
 */
import type { AcceptanceEntry } from './acceptanceEvidence';

export const G2_EVIDENCE: Record<string, AcceptanceEntry> = {
  'AT-57': {
    evidence: ['/src/engine/workbookFreeze.test.ts', '/src/App.freeze.test.tsx'],
    description:
      'The freeze presets, the merge refusal across the band and the file round trips stand unchanged through the wave.',
  },
  'AT-58': {
    evidence: [
      '/src/components/chart/chartKind.test.ts',
      '/src/components/chart/ChartSvg.areas.test.tsx',
      '/src/components/chart/ChartFormatForm.test.tsx',
      '/src/components/chart/area.tsx',
      '/src/components/chart/doughnut.tsx',
      '/scripts/lib/chartProof.mjs',
      '/scripts/lib/chartFormatProof.mjs',
      '/scripts/lib/waveObjections.mjs',
    ],
    description:
      'The area fills under its line and the stacked area piles, the doughnut holds a ring with outside labels, and the form offers each kind what that kind can wear and undoes its look.',
  },
  'AT-59': {
    evidence: ['/src/engine/io/chartRoundtrip.test.ts', '/src/components/chart/chartKind.test.ts'],
    description:
      'The three new chart kinds survive the file round trips and an unknown kind is dropped rather than drawn.',
  },
  'AT-60': {
    evidence: [
      '/src/components/PivotDialog.tsx',
      '/src/components/PivotFieldList.tsx',
      '/src/components/PivotDialog.test.tsx',
      '/src/hooks/pivotFormDescribe.ts',
      '/src/hooks/pivotFormDescribe.test.ts',
      '/scripts/lib/pivotProof.mjs',
    ],
    description:
      'The pivot form opens over the block around the active cell with its source prefilled, every list works from the keyboard alone, and the form names what a pivot does not do.',
  },
  'AT-61': {
    evidence: [
      '/src/engine/pivot/buildPivot.test.ts',
      '/src/engine/pivot/pivotLayout.test.ts',
      '/src/engine/pivot/pivotSheetWords.test.ts',
      '/src/hooks/pivotFormDescribe.test.ts',
      '/src/hooks/useWorkbookController.pivot.test.tsx',
      '/scripts/lib/pivotProof.mjs',
    ],
    description:
      'A confirmed pivot writes a sheet of values headed by the aggregation and the field in the language of the interface, nested in field order, in sort order, with its totals.',
  },
  'AT-62': {
    evidence: [
      '/src/engine/pivot/pivotSheet.test.ts',
      '/src/engine/pivot/pivotSheet.ts',
      '/scripts/lib/waveObjections.mjs',
    ],
    description:
      'A refresh builds the table again in place as one undo step, and a creation takes the sheet away on a second undo.',
  },
  'AT-63': {
    evidence: [
      '/src/engine/io/pivotRoundtrip.test.ts',
      '/src/engine/io/pivotRoundtrip.context.test.ts',
      '/src/engine/pivot/pivotDefinition.test.ts',
      '/src/engine/pivot/pivotDefinition.ts',
      '/src/hooks/useWorkbookController.pivot.test.tsx',
      '/src/components/PivotDialog.test.tsx',
    ],
    description:
      'The pivot definition travels in the grid namespace of both files and survives a reload and the kept local copy — with its words — while a native pivot of a foreign file arrives as values alone, which the form says.',
  },
  'AT-64': {
    evidence: [
      '/src/engine/pivot/pivotRules.test.ts',
      '/scripts/lib/pivotProof.mjs',
      '/scripts/lib/waveObjections.mjs',
    ],
    description:
      'Each bad pivot source is refused with a sentence before anything is written, leaving the workbook and the undo history unchanged.',
  },
  'AT-65': {
    evidence: [
      '/src/engine/io/inflateBudget.test.ts',
      '/src/engine/io/inflateBudget.walk.test.ts',
      '/src/engine/io/importTask.test.ts',
      '/scripts/lib/waveObjections.mjs',
    ],
    description:
      'The archive is counted by what it really inflates against the budget, so an archive that lies about its size is turned away before anything reads into it.',
  },
  'AT-66': {
    evidence: [
      '/src/engine/io/formulaSafety.test.ts',
      '/src/engine/io/formulaGuard.test.ts',
      '/src/engine/io/formulaGuard.names.test.ts',
      '/src/engine/io/export.test.ts',
      '/scripts/lib/pivotProof.mjs',
      '/scripts/lib/waveObjections.mjs',
    ],
    markers: {
      '/src/engine/io/formulaSafety.test.ts': ['(#95)'],
      '/src/engine/io/formulaGuard.test.ts': ['(#95)'],
    },
    description:
      'A formula that reaches out of the workbook is written as a text cell, marked in the grid and counted in a notice that stands before the download; a defined name that carries one is left out of the file and named.',
  },
  'AT-67': {
    evidence: [
      '/src/engine/io/formulaSafety.test.ts',
      '/src/engine/io/formulaGuard.test.ts',
      '/src/engine/io/formulaGuard.names.test.ts',
      '/src/engine/io/importGuard.test.ts',
      '/src/engine/nameFiles.test.ts',
      '/src/hooks/fileMessages.test.ts',
      '/src/engine/sessionReloadBounds.test.ts',
      '/src/hooks/sessionRestore.notice.test.tsx',
      '/scripts/lib/pivotProof.mjs',
      '/scripts/lib/waveObjections.mjs',
    ],
    markers: {
      '/src/engine/sessionReloadBounds.test.ts': ['(#94)'],
      '/src/hooks/sessionRestore.notice.test.tsx': ['(#94)'],
    },
    description:
      'The same constructs arrive from a file as text with the grid marker and a notice that says what was kept, a defined name that carries one is not taken over, and a saved copy brings a typed formula back as text with a notice that says how many, for as long as a copy holds them as formulas.',
  },
  'AT-68': {
    evidence: [
      '/src/i18n/parity.test.ts',
      '/src/engine/pivot/pivotSheetWords.test.ts',
      '/src/hooks/pivotFormDescribe.test.ts',
      '/src/hooks/useWorkbookController.pivot.test.tsx',
      '/src/hooks/fileMessages.test.ts',
    ],
    description:
      'Every sentence the wave adds — refusals, notices, form labels and value headers — exists in both catalogues, and the interface speaks them: a pivot built in German is headed in German.',
  },
  'AT-69': {
    evidence: [
      '/scripts/visual-proof.mjs',
      '/scripts/buyer-veto.mjs',
      '/scripts/lib/pivotProof.mjs',
      '/scripts/lib/waveObjections.mjs',
    ],
    description:
      'The proofs render the wave at a desktop and a phone width, and the buyer veto decides the objections BV-34 to BV-39 against the production build.',
  },
};

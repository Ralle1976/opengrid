/**
 * Where the Wave-18 criteria of docs/ACCEPTANCE_TESTS.md are proven: the extended charts
 * and their look and picture, the defined names in the engine, the form and both files,
 * and the page of the print.
 */
export const WAVE18_EVIDENCE: Record<string, { evidence: string[]; description: string }> = {
  'AT-49': {
    evidence: [
      '/src/types/chart.ts',
      '/src/engine/chartFormat.ts',
      '/src/engine/chartFormat.test.ts',
      '/src/components/chart/ChartSvg.tsx',
      '/src/components/chart/ChartSvg.test.tsx',
      '/src/components/chart/builtinRenderers.ts',
      '/src/components/chart/scatter.tsx',
      '/src/components/chart/radar.tsx',
      '/src/engine/io/chartXml.ts',
      '/src/engine/io/chartXml.test.ts',
      '/src/engine/io/chartRoundtrip.test.ts',
      '/scripts/lib/chartProof.mjs',
      '/scripts/lib/chartValueObjections.mjs',
    ],
    description:
      'Eight kinds are drawn as SVG from the evaluated values, each by its own renderer, and travel in the og:chart namespace of both files.',
  },
  'AT-50': {
    evidence: [
      '/src/engine/chartFormat.ts',
      '/src/engine/chartFormat.test.ts',
      '/src/components/chart/ChartFormatForm.tsx',
      '/src/components/chart/ChartFormatForm.test.tsx',
      '/src/components/chart/ChartCard.test.tsx',
      '/src/engine/io/chartRoundtrip.test.ts',
      '/scripts/lib/chartFormatProof.mjs',
      '/scripts/lib/chartLookObjections.mjs',
    ],
    description:
      'Title, axis titles, legend, data labels, gridlines and the colours of the series apply at once, undo one step and travel through the files.',
  },
  'AT-51': {
    evidence: [
      '/src/components/chart/exportChartPng.ts',
      '/src/components/chart/exportChartPng.test.tsx',
      '/scripts/lib/picture.mjs',
      '/scripts/lib/chartLookObjections.mjs',
    ],
    description:
      'The chart card saves its own chart as a PNG of at least the full room, drawn from its SVG at two pixels per unit.',
  },
  'AT-52': {
    evidence: [
      '/src/engine/names.ts',
      '/src/engine/nameRules.ts',
      '/src/engine/names.test.ts',
      '/src/hooks/useDefinedNames.ts',
      '/src/components/NameFieldsDialog.tsx',
      '/src/components/NameListDialog.tsx',
      '/src/components/NameBoxField.tsx',
      '/src/App.names.test.tsx',
      '/src/App.nameBox.test.tsx',
      '/src/App.nameManager.test.tsx',
      '/scripts/lib/namesProof.mjs',
      '/scripts/lib/namesObjections.mjs',
    ],
    description:
      'The form takes a name, a comment and a scope over the selection, refuses what a name may not be, and the manager lists what was kept.',
  },
  'AT-53': {
    evidence: [
      '/src/engine/names.ts',
      '/src/engine/names.test.ts',
      '/src/engine/engineSheets.ts',
      '/src/hooks/useDefinedNames.ts',
      '/src/components/NameManagerDialog.tsx',
      '/src/App.nameManager.test.tsx',
      '/scripts/lib/namesProof.mjs',
      '/scripts/lib/namesObjections.mjs',
    ],
    description:
      'Formulas read the names, a renaming follows into the formulas, a sheet rename keeps the value, and a deletion asks and counts the broken formulas.',
  },
  'AT-54': {
    evidence: [
      '/src/engine/io/namesRead.ts',
      '/src/engine/io/xlsxNames.ts',
      '/src/engine/io/odsNames.ts',
      '/src/engine/io/nameRead.test.ts',
      '/src/engine/io/nameWrite.test.ts',
      '/scripts/lib/namesFiles.mjs',
      '/scripts/lib/namesFileObjections.mjs',
    ],
    description:
      'Both formats carry the names with their scope and comment, a foreign defined name is imported so its formula resolves, and a name into another file is left out with a sentence.',
  },
  'AT-55': {
    evidence: [
      '/src/engine/pageSetup.ts',
      '/src/engine/pageSetup.test.ts',
      '/src/engine/io/xlsxPageSetup.ts',
      '/src/engine/io/pageSetupRoundtrip.test.ts',
      '/src/components/PrintSetupDialog.tsx',
      '/src/components/PrintSetupDialog.test.tsx',
      '/src/hooks/usePrintSetup.ts',
      '/scripts/lib/printProof.mjs',
      '/scripts/lib/printObjections.mjs',
    ],
    description:
      'The page form sets paper, margins, scale and area; the @page rule and the print area reach the paper; the XLSX carries the page and the form says where the browser and the ODS export end.',
  },
  'AT-56': {
    evidence: [
      '/src/components/TopBar.tsx',
      '/src/components/TopBar.test.tsx',
      '/src/components/TopBarMenu.test.tsx',
      '/src/components/TopBarMenu.placement.test.tsx',
      '/src/i18n/parity.test.ts',
      '/scripts/lib/localeProof.mjs',
      '/scripts/lib/topBarObjections.mjs',
    ],
    description:
      'The bar is one row from 320 to 1440 px, the language hangs in one list behind one button, and the choice survives a reload.',
  },
};

import type { OpenGridCommandActions, SuiteCommand } from './types';

/** The commands of the file menu: import, the exports, the sample, the print. */
export function fileCommands(actions: OpenGridCommandActions): SuiteCommand[] {
  return [
    {
      id: 'file.import',
      label: 'Import Workbook or Text Table (.xlsx, .ods, .csv, .tsv)',
      category: 'File',
      keywords: ['open', 'load', 'upload', 'xlsx', 'ods', 'csv', 'tsv', 'txt', 'text table'],
      run: actions.importFile,
    },
    {
      id: 'file.export.xlsx',
      label: 'Export Workbook as Excel (.xlsx)',
      category: 'File',
      keywords: ['download', 'save', 'excel', 'xlsx'],
      run: actions.exportXlsx,
    },
    {
      id: 'file.export.ods',
      label: 'Export Workbook as OpenDocument (.ods)',
      category: 'File',
      keywords: ['download', 'save', 'libreoffice', 'calc', 'ods'],
      run: actions.exportOds,
    },
    {
      id: 'file.export.csv',
      label: 'Export Active Sheet as CSV (.csv)',
      category: 'File',
      keywords: ['download', 'save', 'csv', 'comma'],
      run: actions.exportCsv,
    },
    {
      id: 'file.examples',
      label: 'Open Examples & Demos Gallery',
      category: 'File',
      keywords: ['examples', 'demos', 'templates', 'showcase', 'finance', 'loan', 'budget'],
      run: actions.openExamples,
    },
    {
      id: 'file.newBlank',
      label: 'New Blank Workbook',
      category: 'File',
      keywords: ['new', 'blank', 'empty', 'reset', 'clean'],
      run: actions.newBlank,
    },
    {
      id: 'file.sample',
      label: 'Reset to Sample Ledger',
      category: 'File',
      keywords: ['sample', 'reset', 'demo', 'ledger', 'clear'],
      run: actions.loadSample,
    },
    {
      id: 'file.print',
      label: 'Print Sheet or Save as PDF',
      category: 'File',
      shortcut: 'Ctrl+P',
      bindings: [{ key: 'p', mod: true }],
      // The word "export" belongs to the three exports alone, so the palette keeps them apart.
      keywords: ['print', 'pdf', 'paper', 'printer'],
      run: actions.print,
    },
    {
      id: 'file.rename',
      label: 'Rename Workbook…',
      category: 'File',
      keywords: ['rename', 'title', 'name', 'workbook', 'document', 'filename'],
      run: () => actions.renameWorkbook?.(),
    },
  ];
}

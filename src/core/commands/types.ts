export type CommandCategory = 'File' | 'Edit' | 'Data' | 'View' | 'Sheet' | 'Help';

export interface KeyBinding {
  key: string;
  /** The key's place on the keyboard, for a chord a layout or Shift would spell otherwise. */
  code?: string;
  mod?: boolean;
  shift?: boolean;
  alt?: boolean;
}

export interface SuiteCommand {
  id: string;
  label: string;
  category: CommandCategory;
  shortcut?: string;
  bindings?: KeyBinding[];
  keywords?: string[];
  run: () => void | Promise<void>;
  /** Whether the command is currently disabled; a disabled command shows but cannot be run. */
  disabled?: boolean | (() => boolean);
}

export interface OpenGridCommandActions {
  toggleCommandPalette: () => void;
  importFile: () => void;
  exportXlsx: () => void | Promise<void>;
  exportOds: () => void | Promise<void>;
  exportCsv: () => void | Promise<void>;
  loadSample: () => void;
  openExamples: () => void;
  newBlank: () => void;
  renameWorkbook?: () => void;
  print: () => void;
  openFind: () => void;
  openReplace: () => void;
  openPasteSpecial: () => void;
  copy: () => void;
  cut: () => void;
  paste: () => void;
  addSheet: () => void;
  openSortDialog: () => void;
  sortAscending: () => void;
  sortDescending: () => void;
  insertRows: () => void;
  deleteRows: () => void;
  insertColumns: () => void;
  deleteColumns: () => void;
  toggleChart: () => void;
  freezeFirstRow: () => void;
  freezeFirstColumn: () => void;
  freezeToSelection: () => void;
  unfreezePanes: () => void;
  fillDown: () => void;
  fillRight: () => void;
  mergeCells: () => void;
  unmergeCells: () => void;
  toggleAutoFilter: () => void;
  openConditionalFormatting: () => void;
  defineName: () => void;
  openNameManager: () => void;
  hideSelectionRows: () => void;
  unhideSelectionRows: () => void;
  hideSelectionCols: () => void;
  unhideSelectionCols: () => void;
  unhideAllRows: () => void;
  unhideAllCols: () => void;
  toggleHelp: () => void;
  // Pivot commands
  openPivotDialog: () => void;
  closePivotDialog: () => void;
  refreshPivot: (sheetIndex: number) => void;
  /** The sheet the commands act on: a refresh belongs to the sheet it stands on. */
  activeSheetIndex: number;
  getPivotDisabled: () => boolean;
  getPivotRefreshDisabled: () => boolean;
  // Wave G4 Pro commands
  openValidation: () => void;
  editComment: () => void;
  openCommentsDrawer: () => void;
  openHyperlink: () => void;
  openHyperlinkTarget: () => void;
  removeDuplicates: () => void;
  textToColumns: () => void;
  goalSeek: () => void;
  openFormatDepth: () => void;
  toggleSheetProtection: () => void;
  // Wave G5 Formula Audit & Workbook Search
  openWorkbookFind?: () => void;
  toggleFormulaAudit?: () => void;
  tracePrecedents?: () => void;
  traceDependents?: () => void;
  clearFormulaAudit?: () => void;
}

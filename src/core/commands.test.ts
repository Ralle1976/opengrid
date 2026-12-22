import { describe, expect, it, vi } from 'vitest';
import {
  createOpenGridCommands,
  filterSuiteCommands,
  matchSuiteCommand,
  type OpenGridCommandActions,
} from './commands';

function makeActions(): OpenGridCommandActions {
  return {
    toggleCommandPalette: vi.fn(),
    importFile: vi.fn(),
    exportXlsx: vi.fn(),
    exportOds: vi.fn(),
    exportCsv: vi.fn(),
    loadSample: vi.fn(),
    openExamples: vi.fn(),
    newBlank: vi.fn(),
    print: vi.fn(),
    openFind: vi.fn(),
    openReplace: vi.fn(),
    openPasteSpecial: vi.fn(),
    copy: vi.fn(),
    cut: vi.fn(),
    paste: vi.fn(),
    addSheet: vi.fn(),
    openSortDialog: vi.fn(),
    sortAscending: vi.fn(),
    sortDescending: vi.fn(),
    insertRows: vi.fn(),
    deleteRows: vi.fn(),
    insertColumns: vi.fn(),
    deleteColumns: vi.fn(),
    toggleChart: vi.fn(),
    freezeFirstRow: vi.fn(),
    freezeFirstColumn: vi.fn(),
    freezeToSelection: vi.fn(),
    unfreezePanes: vi.fn(),
    toggleHelp: vi.fn(),
    fillDown: vi.fn(),
    fillRight: vi.fn(),
    mergeCells: vi.fn(),
    unmergeCells: vi.fn(),
    toggleAutoFilter: vi.fn(),
    openConditionalFormatting: vi.fn(),
    hideSelectionRows: vi.fn(),
    unhideSelectionRows: vi.fn(),
    hideSelectionCols: vi.fn(),
    unhideSelectionCols: vi.fn(),
    unhideAllRows: vi.fn(),
    unhideAllCols: vi.fn(),
    defineName: vi.fn(),
    openNameManager: vi.fn(),
    // Pivot commands
    openPivotDialog: vi.fn(),
    closePivotDialog: vi.fn(),
    refreshPivot: vi.fn(),
    activeSheetIndex: 0,
    getPivotDisabled: vi.fn(() => false),
    getPivotRefreshDisabled: vi.fn(() => false),
    openValidation: vi.fn(),
    editComment: vi.fn(),
    openCommentsDrawer: vi.fn(),
    openHyperlink: vi.fn(),
    openHyperlinkTarget: vi.fn(),
    removeDuplicates: vi.fn(),
    textToColumns: vi.fn(),
    goalSeek: vi.fn(),
    openFormatDepth: vi.fn(),
    toggleSheetProtection: vi.fn(),
  };
}

describe('SuiteCommand registry & dispatcher', () => {
  it('registers all file, edit, sheet, view, and help commands', () => {
    const actions = makeActions();
    const commands = createOpenGridCommands(actions);
    const ids = commands.map((c) => c.id);

    expect(ids).toContain('palette.toggle');
    expect(ids).toContain('file.import');
    expect(ids).toContain('file.export.xlsx');
    expect(ids).toContain('file.export.ods');
    expect(ids).toContain('file.export.csv');
    expect(ids).toContain('file.sample');
    expect(ids).toContain('file.rename');
    expect(ids).toContain('find.open');
    expect(ids).toContain('replace.open');
    expect(ids).toContain('edit.copy');
    expect(ids).toContain('edit.cut');
    expect(ids).toContain('edit.paste');
    expect(ids).toContain('sheet.add');
    expect(ids).toContain('view.chart.toggle');
    expect(ids).toContain('view.freeze.row');
    expect(ids).toContain('view.freeze.col');
    expect(ids).toContain('view.freeze.selection');
    expect(ids).toContain('view.freeze.clear');
    expect(ids).toContain('help.toggle');
    expect(ids).toContain('data.sort.open');
    expect(ids).toContain('data.sort.asc');
    expect(ids).toContain('data.sort.desc');
    expect(ids).toContain('data.rows.insert');
    expect(ids).toContain('data.rows.delete');
    expect(ids).toContain('data.columns.insert');
    expect(ids).toContain('data.columns.delete');
    expect(ids).toContain('view.hide.rows');
    expect(ids).toContain('view.unhide.rows');
    expect(ids).toContain('view.hide.cols');
    expect(ids).toContain('view.unhide.cols');
    expect(ids).toContain('view.unhide.allRows');
    expect(ids).toContain('view.unhide.allCols');
  });

  it('runs the hiding commands through their actions', () => {
    const actions = makeActions();
    const commands = createOpenGridCommands(actions);

    for (const id of [
      'view.hide.rows',
      'view.unhide.rows',
      'view.hide.cols',
      'view.unhide.cols',
      'view.unhide.allRows',
      'view.unhide.allCols',
    ]) {
      commands.find((c) => c.id === id)?.run();
    }

    expect(actions.hideSelectionRows).toHaveBeenCalledTimes(1);
    expect(actions.unhideSelectionRows).toHaveBeenCalledTimes(1);
    expect(actions.hideSelectionCols).toHaveBeenCalledTimes(1);
    expect(actions.unhideSelectionCols).toHaveBeenCalledTimes(1);
    expect(actions.unhideAllRows).toHaveBeenCalledTimes(1);
    expect(actions.unhideAllCols).toHaveBeenCalledTimes(1);
  });

  it('keeps the exports first and alone for the query the buyer types', () => {
    const commands = createOpenGridCommands(makeActions());
    const every = commands.filter((c) => c.id !== 'palette.toggle').map((c) => c.id);
    expect(every.indexOf('file.export.xlsx')).toBeLessThan(6);
    expect(filterSuiteCommands(commands, 'export').map((c) => c.id)).toEqual([
      'file.export.xlsx',
      'file.export.ods',
      'file.export.csv',
    ]);
  });

  it('gives the copy, the cut and the paste no binding, because the grid owns their chords', () => {
    const commands = createOpenGridCommands(makeActions());
    const shown = commands.filter((c) => ['edit.copy', 'edit.cut', 'edit.paste'].includes(c.id));

    expect(shown.map((c) => [c.shortcut, c.bindings])).toEqual([
      ['Ctrl+C', undefined],
      ['Ctrl+X', undefined],
      ['Ctrl+V', undefined],
    ]);
    // The query of the paste special names the plain paste first.
    expect(filterSuiteCommands(commands, 'paste').map((c) => c.id)).toEqual([
      'edit.paste',
      'edit.pasteSpecial',
    ]);
  });

  it('runs the copy, the cut and the paste through their actions', () => {
    const actions = makeActions();
    const commands = createOpenGridCommands(actions);

    commands.find((c) => c.id === 'edit.copy')?.run();
    commands.find((c) => c.id === 'edit.cut')?.run();
    commands.find((c) => c.id === 'edit.paste')?.run();

    expect(actions.copy).toHaveBeenCalledTimes(1);
    expect(actions.cut).toHaveBeenCalledTimes(1);
    expect(actions.paste).toHaveBeenCalledTimes(1);
  });

  it('runs the data commands through their actions', () => {
    const actions = makeActions();
    const commands = createOpenGridCommands(actions);

    commands.find((c) => c.id === 'data.sort.open')?.run();
    commands.find((c) => c.id === 'data.sort.asc')?.run();
    commands.find((c) => c.id === 'data.sort.desc')?.run();
    commands.find((c) => c.id === 'data.rows.insert')?.run();
    commands.find((c) => c.id === 'data.rows.delete')?.run();
    commands.find((c) => c.id === 'data.columns.insert')?.run();
    commands.find((c) => c.id === 'data.columns.delete')?.run();

    expect(actions.openSortDialog).toHaveBeenCalledTimes(1);
    expect(actions.sortAscending).toHaveBeenCalledTimes(1);
    expect(actions.sortDescending).toHaveBeenCalledTimes(1);
    expect(actions.insertRows).toHaveBeenCalledTimes(1);
    expect(actions.deleteRows).toHaveBeenCalledTimes(1);
    expect(actions.insertColumns).toHaveBeenCalledTimes(1);
    expect(actions.deleteColumns).toHaveBeenCalledTimes(1);
  });

  it('finds the new data commands by query', () => {
    const commands = createOpenGridCommands(makeActions());

    const sortMatches = filterSuiteCommands(commands, 'data sort');
    expect(sortMatches.map((c) => c.id)).toEqual(['data.sort.open', 'data.sort.asc', 'data.sort.desc']);

    const insertRowMatches = filterSuiteCommands(commands, 'insert row');
    expect(insertRowMatches.map((c) => c.id)).toEqual(['data.rows.insert']);
  });

  it('matches declarative keybindings and respects modifier flags', () => {
    const actions = makeActions();
    const commands = createOpenGridCommands(actions);

    const ctrlK = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true });
    expect(matchSuiteCommand(ctrlK, commands)?.id).toBe('palette.toggle');

    const cmdK = new KeyboardEvent('keydown', { key: 'K', metaKey: true });
    expect(matchSuiteCommand(cmdK, commands)?.id).toBe('palette.toggle');

    const ctrlShiftC = new KeyboardEvent('keydown', { key: 'C', ctrlKey: true, shiftKey: true });
    expect(matchSuiteCommand(ctrlShiftC, commands)?.id).toBe('view.chart.toggle');

    // Ctrl+C (copy) must NOT match Ctrl+Shift+C
    const ctrlC = new KeyboardEvent('keydown', { key: 'c', ctrlKey: true });
    expect(matchSuiteCommand(ctrlC, commands)).toBeUndefined();

    const f1 = new KeyboardEvent('keydown', { key: 'F1' });
    expect(matchSuiteCommand(f1, commands)?.id).toBe('help.toggle');

    const ctrlSlash = new KeyboardEvent('keydown', { key: '/', ctrlKey: true });
    expect(matchSuiteCommand(ctrlSlash, commands)?.id).toBe('help.toggle');
  });

  it('reads the hiding chords from the place of the key, so a layout cannot swallow them', () => {
    const commands = createOpenGridCommands(makeActions());

    const hideRows = new KeyboardEvent('keydown', {
      key: 'h',
      code: 'KeyH',
      ctrlKey: true,
      altKey: true,
    });
    expect(matchSuiteCommand(hideRows, commands)?.id).toBe('view.hide.rows');

    // Shift makes a capital of the letter, and the chord still names the same key.
    const unhideRows = new KeyboardEvent('keydown', {
      key: 'H',
      code: 'KeyH',
      ctrlKey: true,
      altKey: true,
      shiftKey: true,
    });
    expect(matchSuiteCommand(unhideRows, commands)?.id).toBe('view.unhide.rows');

    // A German keyboard with AltGr held turns Ctrl+Alt+H into a character of its own.
    const altGr = new KeyboardEvent('keydown', {
      key: 'ħ',
      code: 'KeyH',
      ctrlKey: true,
      altKey: true,
    });
    expect(matchSuiteCommand(altGr, commands)?.id).toBe('view.hide.rows');

    const hideCols = new KeyboardEvent('keydown', {
      key: 'j',
      code: 'KeyJ',
      ctrlKey: true,
      altKey: true,
    });
    expect(matchSuiteCommand(hideCols, commands)?.id).toBe('view.hide.cols');

    // Ctrl+H belongs to find & replace, and the chord without Alt hides nothing.
    const ctrlH = new KeyboardEvent('keydown', { key: 'h', code: 'KeyH', ctrlKey: true });
    expect(matchSuiteCommand(ctrlH, commands)?.id).toBe('replace.open');
    const altH = new KeyboardEvent('keydown', { key: 'h', code: 'KeyH', altKey: true });
    expect(matchSuiteCommand(altH, commands)).toBeUndefined();
  });

  it('filters commands by multi-token query across label, category, and keywords', () => {
    const actions = makeActions();
    const commands = createOpenGridCommands(actions);

    const odsMatches = filterSuiteCommands(commands, 'export ods');
    expect(odsMatches.map((c) => c.id)).toEqual(['file.export.ods']);

    const libreMatches = filterSuiteCommands(commands, 'libreoffice');
    expect(libreMatches.map((c) => c.id)).toEqual(['file.export.ods']);

    const emptyMatches = filterSuiteCommands(commands, 'nonexistent-xyz');
    expect(emptyMatches).toHaveLength(0);
  });
});

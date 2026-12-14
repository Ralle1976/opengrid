import type { OpenGridCommandActions, SuiteCommand } from './types';

/** The commands of the data: sorting, rows, columns, fill, merge, filter, rules, names, pivot. */
export function dataCommands(actions: OpenGridCommandActions): SuiteCommand[] {
  return [
    {
      id: 'data.sort.open',
      label: 'Open the Sort Dialog (Rows, Columns, Custom Lists)',
      category: 'Data',
      // The browser takes Ctrl+Shift+S for "Save page as", so the sort takes a chord of its own.
      shortcut: 'Ctrl+Alt+S',
      bindings: [{ key: 's', mod: true, alt: true }],
      keywords: [
        'sort', 'order', 'columns', 'levels', 'header', 'dialog', 'rows', 'left to right', 'case', 'custom list',
      ],
      run: actions.openSortDialog,
    },
    {
      id: 'data.sort.asc',
      label: 'Sort the Rows by the Column of the Active Cell (A→Z)',
      category: 'Data',
      keywords: ['sort', 'order', 'ascending', 'alphabetical', 'rows'],
      run: actions.sortAscending,
    },
    {
      id: 'data.sort.desc',
      label: 'Sort the Rows by the Column of the Active Cell (Z→A)',
      category: 'Data',
      keywords: ['sort', 'order', 'descending', 'reverse', 'rows'],
      run: actions.sortDescending,
    },
    {
      id: 'data.rows.insert',
      label: 'Insert Row(s) Above Selection',
      category: 'Data',
      keywords: ['insert', 'add', 'row', 'rows', 'above'],
      run: actions.insertRows,
    },
    {
      id: 'data.rows.delete',
      label: 'Delete Selected Row(s)',
      category: 'Data',
      keywords: ['delete', 'remove', 'row', 'rows'],
      run: actions.deleteRows,
    },
    {
      id: 'data.columns.insert',
      label: 'Insert Column(s) Left of Selection',
      category: 'Data',
      keywords: ['insert', 'add', 'column', 'columns', 'left'],
      run: actions.insertColumns,
    },
    {
      id: 'data.columns.delete',
      label: 'Delete Selected Column(s)',
      category: 'Data',
      keywords: ['delete', 'remove', 'column', 'columns'],
      run: actions.deleteColumns,
    },
    {
      id: 'data.fill.down',
      label: 'Fill Selection Down (Ctrl+D)',
      category: 'Data',
      shortcut: 'Ctrl+D',
      keywords: ['fill', 'series', 'autofill', 'down', 'copy'],
      run: actions.fillDown,
    },
    {
      id: 'data.fill.right',
      label: 'Fill Selection Right (Ctrl+R)',
      category: 'Data',
      shortcut: 'Ctrl+R',
      keywords: ['fill', 'series', 'autofill', 'right', 'copy'],
      run: actions.fillRight,
    },
    {
      id: 'data.merge',
      label: 'Merge Cells of the Selection',
      category: 'Data',
      keywords: ['merge', 'combine', 'join', 'cells'],
      run: actions.mergeCells,
    },
    {
      id: 'data.unmerge',
      label: 'Split Merged Cells',
      category: 'Data',
      keywords: ['merge', 'unmerge', 'split', 'cells'],
      run: actions.unmergeCells,
    },
    {
      id: 'data.filter.toggle',
      label: 'Turn the Auto-Filter On / Off',
      category: 'Data',
      keywords: ['filter', 'autofilter', 'hide', 'rows', 'values', 'dropdown'],
      // The shortcut Excel uses for the Auto-Filter.
      shortcut: 'Ctrl+Shift+L',
      bindings: [{ key: 'l', mod: true, shift: true }],
      run: actions.toggleAutoFilter,
    },
    {
      id: 'data.conditional.open',
      label: 'Open Conditional Formatting',
      category: 'Data',
      keywords: ['conditional', 'formatting', 'highlight', 'rule', 'colour', 'color'],
      run: actions.openConditionalFormatting,
    },
    {
      id: 'data.names.define',
      label: 'Define a Name for the Selection',
      category: 'Data',
      keywords: ['name', 'named', 'range', 'define', 'selection'],
      run: actions.defineName,
    },
    {
      id: 'data.names.manage',
      label: 'Open the Name Manager',
      category: 'Data',
      // The chord Excel keeps for its Name Manager, and LibreOffice Calc for its names.
      shortcut: 'Ctrl+F3',
      bindings: [{ key: 'F3', mod: true }],
      keywords: ['name', 'names', 'manager', 'defined'],
      run: actions.openNameManager,
    },
    // Pivot commands
    {
      id: 'data.pivot.insert',
      label: 'Insert Pivot Table…',
      category: 'Data',
      keywords: ['pivot', 'pivot table', 'aggregation', 'summary', 'insert'],
      run: actions.openPivotDialog,
      // Disabled when selection is too small or no data
      disabled: actions.getPivotDisabled,
    },
    {
      id: 'data.pivot.refresh',
      label: 'Refresh Pivot Table',
      category: 'Data',
      keywords: ['pivot', 'refresh', 'update', 'recalculate'],
      run: () => actions.refreshPivot(actions.activeSheetIndex),
      // Only enabled when active sheet is a pivot target
      disabled: actions.getPivotRefreshDisabled,
    },
  ];
}

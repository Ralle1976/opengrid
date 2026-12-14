import type { OpenGridCommandActions, SuiteCommand } from './types';

/** The commands of the chart panel and of the frozen panes. */
export function viewPanesCommands(actions: OpenGridCommandActions): SuiteCommand[] {
  return [
    {
      id: 'view.chart.toggle',
      label: 'Toggle Selection Chart Summary',
      category: 'View',
      shortcut: 'Ctrl+Shift+C',
      bindings: [{ key: 'c', mod: true, shift: true }],
      keywords: ['chart', 'sparkline', 'graph', 'summary'],
      run: actions.toggleChart,
    },
    {
      id: 'view.freeze.row',
      label: 'Freeze First Row',
      category: 'View',
      keywords: ['freeze', 'pin', 'header row', 'panes', 'sticky'],
      run: actions.freezeFirstRow,
    },
    {
      id: 'view.freeze.col',
      label: 'Freeze First Column',
      category: 'View',
      keywords: ['freeze', 'pin', 'header column', 'panes', 'sticky'],
      run: actions.freezeFirstColumn,
    },
    {
      id: 'view.freeze.selection',
      label: 'Freeze Panes Up To Selection',
      category: 'View',
      keywords: ['freeze', 'pin', 'panes', 'split', 'sticky'],
      run: actions.freezeToSelection,
    },
    {
      id: 'view.freeze.clear',
      label: 'Unfreeze Panes',
      category: 'View',
      keywords: ['freeze', 'unfreeze', 'unpin', 'panes', 'clear'],
      run: actions.unfreezePanes,
    },
  ];
}

/** The commands that hide and show rows and columns. */
export function viewHideCommands(actions: OpenGridCommandActions): SuiteCommand[] {
  return [
    {
      id: 'view.hide.rows',
      label: 'Hide the Rows of the Selection',
      category: 'View',
      // Excel hides rows with Ctrl+9, which the browser holds for its last tab.
      shortcut: 'Ctrl+Alt+H',
      bindings: [{ key: 'h', code: 'KeyH', mod: true, alt: true }],
      keywords: ['hide', 'rows', 'out of view', 'ausblenden', 'zeilen'],
      run: actions.hideSelectionRows,
    },
    {
      id: 'view.unhide.rows',
      label: 'Show the Hidden Rows the Selection Touches',
      category: 'View',
      shortcut: 'Ctrl+Alt+Shift+H',
      bindings: [{ key: 'h', code: 'KeyH', mod: true, alt: true, shift: true }],
      keywords: ['unhide', 'show', 'rows', 'again', 'einblenden', 'zeilen'],
      run: actions.unhideSelectionRows,
    },
    {
      id: 'view.hide.cols',
      label: 'Hide the Columns of the Selection',
      category: 'View',
      // Excel hides columns with Ctrl+0, which the browser holds for its zoom.
      shortcut: 'Ctrl+Alt+J',
      bindings: [{ key: 'j', code: 'KeyJ', mod: true, alt: true }],
      keywords: ['hide', 'columns', 'out of view', 'ausblenden', 'spalten'],
      run: actions.hideSelectionCols,
    },
    {
      id: 'view.unhide.cols',
      label: 'Show the Hidden Columns the Selection Touches',
      category: 'View',
      shortcut: 'Ctrl+Alt+Shift+J',
      bindings: [{ key: 'j', code: 'KeyJ', mod: true, alt: true, shift: true }],
      keywords: ['unhide', 'show', 'columns', 'again', 'einblenden', 'spalten'],
      run: actions.unhideSelectionCols,
    },
    {
      id: 'view.unhide.allRows',
      label: 'Show Every Row Hidden by Hand',
      category: 'View',
      keywords: ['unhide', 'show', 'all', 'rows', 'einblenden', 'zeilen'],
      run: actions.unhideAllRows,
    },
    {
      id: 'view.unhide.allCols',
      label: 'Show Every Column Hidden by Hand',
      category: 'View',
      keywords: ['unhide', 'show', 'all', 'columns', 'einblenden', 'spalten'],
      run: actions.unhideAllCols,
    },
  ];
}

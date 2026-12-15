import type { OpenGridCommandActions, SuiteCommand } from './types';

/** The command that opens the palette. */
export function paletteCommands(actions: OpenGridCommandActions): SuiteCommand[] {
  return [
    {
      id: 'palette.toggle',
      label: 'Open Command Palette',
      category: 'Help',
      shortcut: 'Ctrl+K',
      bindings: [{ key: 'k', mod: true }],
      keywords: ['commands', 'actions', 'menu'],
      run: actions.toggleCommandPalette,
    },
  ];
}

/** The commands of the sheets. */
export function sheetCommands(actions: OpenGridCommandActions): SuiteCommand[] {
  return [
    {
      id: 'sheet.add',
      label: 'Add New Sheet',
      category: 'Sheet',
      keywords: ['new tab', 'worksheet', 'insert sheet'],
      run: actions.addSheet,
    },
  ];
}

/** The command that opens the help. */
export function helpCommands(actions: OpenGridCommandActions): SuiteCommand[] {
  return [
    {
      id: 'help.toggle',
      label: 'Open Help Center',
      category: 'Help',
      shortcut: 'F1 / Ctrl+/',
      bindings: [{ key: 'f1' }, { key: '/', mod: true }],
      keywords: ['help', 'shortcuts', 'formulas', 'videos', 'glossary', 'guide'],
      run: actions.toggleHelp,
    },
  ];
}

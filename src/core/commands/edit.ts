import type { OpenGridCommandActions, SuiteCommand } from './types';

/** The commands of the clipboard and of finding. */
export function editCommands(actions: OpenGridCommandActions): SuiteCommand[] {
  return [
    {
      id: 'find.open',
      label: 'Find in Sheet',
      category: 'Edit',
      shortcut: 'Ctrl+F',
      bindings: [{ key: 'f', mod: true }],
      keywords: ['search', 'find'],
      run: actions.openFind,
    },
    {
      id: 'replace.open',
      label: 'Find & Replace in Sheet',
      category: 'Edit',
      shortcut: 'Ctrl+H',
      bindings: [{ key: 'h', mod: true }],
      keywords: ['replace', 'substitute'],
      run: actions.openReplace,
    },
    // The grid owns the three chords; a binding here would run the copy a second time.
    {
      id: 'edit.copy',
      label: 'Copy',
      category: 'Edit',
      shortcut: 'Ctrl+C',
      keywords: ['clipboard', 'selection'],
      run: actions.copy,
    },
    {
      id: 'edit.cut',
      label: 'Cut',
      category: 'Edit',
      shortcut: 'Ctrl+X',
      keywords: ['clipboard', 'selection'],
      run: actions.cut,
    },
    {
      id: 'edit.paste',
      label: 'Paste',
      category: 'Edit',
      shortcut: 'Ctrl+V',
      keywords: ['clipboard'],
      run: actions.paste,
    },
    {
      id: 'edit.pasteSpecial',
      label: 'Paste Special (Values Only, Formatting Only, Transposed)',
      category: 'Edit',
      // Excel's chord for the paste special; the browser holds no Alt chord.
      shortcut: 'Ctrl+Alt+V',
      bindings: [{ key: 'v', mod: true, alt: true }],
      keywords: ['paste', 'special', 'values', 'formats', 'transpose', 'mirror'],
      run: actions.openPasteSpecial,
    },
  ];
}

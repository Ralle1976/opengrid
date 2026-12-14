import type { OpenGridCommandActions, SuiteCommand } from './types';
import { dataCommands } from './data';
import { editCommands } from './edit';
import { fileCommands } from './file';
import { helpCommands, paletteCommands, sheetCommands } from './shell';
import { viewHideCommands, viewPanesCommands } from './view';

export type { CommandCategory, KeyBinding, OpenGridCommandActions, SuiteCommand } from './types';
export { filterSuiteCommands, matchSuiteCommand, matchesKeyBinding } from './match';

/** The commands in the order the palette shows them; the order is part of the contract. */
export function createOpenGridCommands(actions: OpenGridCommandActions): SuiteCommand[] {
  return [
    ...paletteCommands(actions),
    ...fileCommands(actions),
    ...editCommands(actions),
    ...sheetCommands(actions),
    ...viewPanesCommands(actions),
    ...helpCommands(actions),
    ...dataCommands(actions),
    ...viewHideCommands(actions),
  ];
}

// The interface language decides what a command is called. A command without a
// dictionary entry keeps its own label, so a new command still shows up.

import type { CommandCategory, SuiteCommand } from '../core/commands';
import type { Messages } from './messages';

type Translate = (key: keyof Messages, vars?: Record<string, string | number>) => string;

/** The command name in the language of the interface. */
export function commandLabel(cmd: SuiteCommand, t: Translate): string {
  const key = ('cmd.' + cmd.id) as keyof Messages;
  const localized = t(key);
  return localized === key ? cmd.label : localized;
}

/** The command's category in the language of the interface. */
export function commandCategoryLabel(category: CommandCategory, t: Translate): string {
  const key = ('cmd.cat.' + category.toLowerCase()) as keyof Messages;
  const localized = t(key);
  return localized === key ? category : localized;
}

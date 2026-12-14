import { useEffect, useRef } from 'react';
import {
  createOpenGridCommands,
  matchSuiteCommand,
  type OpenGridCommandActions,
  type SuiteCommand,
} from '../core/commands';

/**
 * The commands of this app, and the keys that start one from anywhere in the page.
 * While a dialog has the word, the keys are suspended: a command would change the sheet
 * under the dialog, which holds a range of the sheet as it was.
 */
export function useCommandShortcuts(
  actions: OpenGridCommandActions,
  suspended = false
): SuiteCommand[] {
  const commands = createOpenGridCommands(actions);
  // The listener is attached once, so it has to find the latest actions itself.
  const commandsRef = useRef<SuiteCommand[]>(commands);
  commandsRef.current = commands;

  useEffect(() => {
    if (suspended) return;
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      const matched = matchSuiteCommand(e, commandsRef.current);
      if (!matched) return;
      e.preventDefault();
      void matched.run();
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [suspended]);

  return commands;
}

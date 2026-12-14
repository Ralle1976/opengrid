import type { KeyBinding, SuiteCommand } from './types';

export function matchesKeyBinding(e: KeyboardEvent, binding: KeyBinding): boolean {
  const isMod = e.ctrlKey || e.metaKey;
  if (Boolean(binding.mod) !== isMod) return false;
  if (Boolean(binding.shift) !== e.shiftKey) return false;
  if (Boolean(binding.alt) !== e.altKey) return false;
  // A chord that names the key's place is read from the place: AltGr makes a euro sign of
  // Ctrl+Alt+E on a German keyboard, and Shift makes a capital of a letter.
  if (binding.code) return e.code === binding.code;
  return e.key.toLowerCase() === binding.key.toLowerCase();
}

export function matchSuiteCommand(
  e: KeyboardEvent,
  commands: readonly SuiteCommand[]
): SuiteCommand | undefined {
  for (const cmd of commands) {
    if (!cmd.bindings) continue;
    for (const binding of cmd.bindings) {
      if (matchesKeyBinding(e, binding)) {
        return cmd;
      }
    }
  }
  return undefined;
}

export function filterSuiteCommands(
  commands: readonly SuiteCommand[],
  query: string
): SuiteCommand[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [...commands];
  const tokens = trimmed.split(/\s+/);
  return commands.filter((cmd) => {
    const haystack = [cmd.label, cmd.category, cmd.id, cmd.shortcut ?? '', ...(cmd.keywords ?? [])]
      .join(' ')
      .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

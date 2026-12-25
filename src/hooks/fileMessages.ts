import type { Messages } from '../i18n/messages';
import type { ExportTold, ImportedWorkbook } from './useWorkbookIo';

/** Turns the keys of the interface into its words. */
export type FileTexts = (key: keyof Messages, vars?: Record<string, string | number>) => string;

// A banner that lists every name of a long file says nothing anymore; the first few stand for the rest.
const NAMED_IN_NOTICE = 5;

const firstNames = (names: string[]): string =>
  `${names.slice(0, NAMED_IN_NOTICE).join(', ')}${names.length > NAMED_IN_NOTICE ? ' …' : ''}`;

/**
 * What an opened file left out, in one notice and in the order it was left out: the counted
 * archive, the cells kept as text, the names left out for what they stand for, and the names
 * that could not be read — the last two apart, for they are missing for different reasons.
 */
export function importSaid(imported: ImportedWorkbook, t: FileTexts): string {
  const said: string[] = [];
  if (imported.reducedProtection) said.push(t('import.reduced'));
  const kept = imported.keptCells ?? 0;
  if (kept === 1) said.push(t('import.keptOne'));
  if (kept > 1) said.push(t('import.kept', { n: kept }));
  const reaching = imported.reachingNames ?? [];
  if (reaching.length === 1) said.push(t('import.reachingName', { names: reaching[0] }));
  if (reaching.length > 1) {
    said.push(t('import.reachingNames', { n: reaching.length, names: firstNames(reaching) }));
  }
  const unread = imported.unreadNames ?? [];
  if (unread.length === 1) said.push(t('names.unreadOne', { names: unread[0] }));
  if (unread.length > 1) said.push(t('names.unread', { n: unread.length, names: firstNames(unread) }));
  return said.join(' ');
}

/** What an export kept out of the file: the cells it wrote as text, and the names it left out. */
export function exportSaid(told: ExportTold, t: FileTexts): string {
  const said: string[] = [];
  if (told.keptCells === 1) said.push(t('export.keptOne'));
  if (told.keptCells > 1) said.push(t('export.kept', { n: told.keptCells }));
  if (told.keptNames.length === 1) said.push(t('export.keptNamesOne', { names: told.keptNames[0] }));
  if (told.keptNames.length > 1) {
    said.push(t('export.keptNames', { n: told.keptNames.length, names: firstNames(told.keptNames) }));
  }
  return said.join(' ');
}

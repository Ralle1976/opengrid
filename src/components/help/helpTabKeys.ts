import type { HelpTabId } from '../../help/helpContent';
import { HELP_TABS } from '../../help/helpContent';

const TAB_ORDER: readonly HelpTabId[] = HELP_TABS.map((tab) => tab.id);

/** The page an arrow, Home or End names from the active one; null for any other key. */
export function neighbouringTab(key: string, active: HelpTabId): HelpTabId | null {
  const index = TAB_ORDER.indexOf(active);
  if (key === 'ArrowRight') return TAB_ORDER[(index + 1) % TAB_ORDER.length];
  if (key === 'ArrowLeft') return TAB_ORDER[(index - 1 + TAB_ORDER.length) % TAB_ORDER.length];
  if (key === 'Home') return TAB_ORDER[0];
  if (key === 'End') return TAB_ORDER[TAB_ORDER.length - 1];
  return null;
}

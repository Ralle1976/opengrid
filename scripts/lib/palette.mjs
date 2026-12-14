/**
 * scripts/lib/palette.mjs — the command palette the way a user drives it: open, search, read, run.
 */
export const PALETTE = '[role="dialog"][aria-label="Command palette"]';
export const SEARCH = 'input[aria-label="Search commands"]';

/** The command names the palette lists, top to bottom. */
export const commandLabels = (page) => page.locator('[role="option"] .og-command-label').allInnerTexts();

/** Searches for `query` and runs the command on top. */
export async function runCommand(page, query) {
  await page.keyboard.press('Control+k');
  await page.locator(SEARCH).fill(query);
  // The key runs the option the list marks; waiting for the mark keeps the key from
  // outrunning the list that the query just shortened.
  await page.locator('[role="option"][aria-selected="true"]').first().waitFor({ state: 'visible' });
  await page.keyboard.press('Enter');
}

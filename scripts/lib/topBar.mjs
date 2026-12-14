/**
 * scripts/lib/topBar.mjs — the commands of the top bar the way a user reaches them. Below
 * 768px the exports, the sample ledger and the printer hang in lists behind one button each;
 * these press the button where the bar holds the command and open its list where it does not.
 */

/** Presses a command of the top bar by its hook: its own button, or the entry of the list that holds it on a narrow screen. */
async function command(page, menu, selector) {
  const own = page.locator(`.og-topbar-actions ${selector}`);
  if (await own.count()) {
    await own.click();
    return;
  }
  await page.locator(`[data-menu="${menu}"]`).click();
  await page.locator(`[role="menu"] ${selector}`).click();
}

/** Puts the sample ledger back into the workbook via the command palette. */
export const loadSample = async (page) => {
  await page.locator('button[aria-label="Open command palette"]').click();
  const search = page.locator('input[aria-label="Search commands"]');
  await search.waitFor({ state: 'visible' });
  await search.fill('Reset to Sample Ledger');
  await page.keyboard.press('Enter');
  await search.waitFor({ state: 'detached' });
};

/** Exports from the top bar: the whole workbook as xlsx or ods, the active sheet as csv. */
export const exportAs = (page, format) => command(page, 'export', `[data-export="${format}"]`);

/** Chooses the language of the interface; both hang in the one list behind the language button. */
export async function chooseLanguage(page, code) {
  await page.locator('[data-menu="language"]').click();
  await page.locator(`[role="menu"] [data-locale="${code}"]`).click();
}

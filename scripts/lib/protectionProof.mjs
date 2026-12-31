/**
 * scripts/lib/protectionProof.mjs — the lock of a sheet in the visual proof: a locked sheet stays
 * when its tab is asked to delete it, and the notice says why.
 */
import { check } from './harness.mjs';
import { DIALOG, openPalette } from './shootHelpers.mjs';

const SEARCH = 'input[aria-label="Search commands"]';
const REFUSAL = 'This sheet is protected';

/**
 * The proof of the lock. The sheet that is open is locked through the palette, then the close of its
 * tab is asked to delete it. `shoot` takes the picture; `prefix` and `stage` name it.
 */
export async function protectionProof(page, shoot, prefix, stage) {
  // A second sheet: the last one of a workbook is never deleted, locked or not.
  await page.locator('button[aria-label="Add sheet"]').click();
  const tabs = page.locator('.og-sheet-tab');
  const before = await tabs.count();
  check(before >= 2, `${stage}: the workbook holds ${before} sheets after one was added`);
  await openPalette(page);
  await page.locator(SEARCH).fill('Protect Sheet');
  await page.keyboard.press('Enter');
  const dialog = page.locator(DIALOG);
  await dialog.getByRole('button', { name: 'Protect Sheet' }).click();
  await dialog.waitFor({ state: 'detached' });
  const locked = page.locator('.og-sheet-tab', { has: page.locator('.og-sheet-lock') });
  const lockedTabs = await locked.count();
  check(lockedTabs === 1, `${stage}: ${lockedTabs} tabs carry the lock, not one`);

  // The close of a tab shows when the tab has the focus; a phone has no hover to show it.
  await locked.locator('.og-sheet-close').focus();
  await page.keyboard.press('Enter');

  const notice = page.getByRole('alert').filter({ hasText: REFUSAL });
  await notice.waitFor({ state: 'visible' });
  const after = await tabs.count();
  check(after === before, `${stage}: the locked sheet was deleted; ${after} tabs remain of ${before}`);
  const badges = await page.locator('.og-protected-badge').count();
  check(badges > 0, `${stage}: the protection badge is gone`);
  await shoot(page, `${prefix}protected-sheet-kept`);
}

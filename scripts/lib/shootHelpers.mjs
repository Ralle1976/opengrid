import path from 'node:path';
import { check, clippedTexts, hiddenBelow, layoutOffenders } from './harness.mjs';

export const LEDGER_TOTAL = 'text=$17,150.00';
export const FIND_BAR = '[role="region"][aria-label="Find and Replace"]';
export const DIALOG = '[role="dialog"]';

/** The shoot of a proof: layout-checked screenshots that land in the artifacts. */
export function makeShoot({ artifactsDir, root, screenshots }) {
  return async (page, name, overlay = null) => {
    // Buttons and panels fade between states; a screenshot must show where they end up.
    await page.waitForTimeout(300);
    const offenders = await layoutOffenders(page, overlay);
    check(offenders.length === 0, `Broken layout in "${name}": ${offenders.join('; ')}`);
    const file = path.join(artifactsDir, `proof-${name}.png`);
    await page.screenshot({ path: file, fullPage: false });
    screenshots.push(path.relative(root, file).replace(/\\/g, '/'));
  };
}

// A list of the top bar, shot while it hangs open: it lies whole inside the window at the
// width of the shot, and every entry of it is readable in full.
export function makeShootList(shoot) {
  return async (page, menu, name) => {
    await page.locator(`[data-menu="${menu}"]`).click();
    await page.locator('[role="menu"]').waitFor({ state: 'visible' });
    await shoot(page, name, '[role="menu"]');
    const cut = await clippedTexts(page, '.og-menu-item');
    check(cut.length === 0, `List "${menu}" cuts off an entry in "${name}": ${cut.join(', ')}`);
    // The language list ticks the language the interface is in, and nothing else.
    if (menu === 'language') {
      const language = await page.evaluate(() => document.documentElement.lang);
      const ticked = await page
        .locator('[role="menu"] [aria-checked="true"]')
        .evaluateAll((items) => items.map((item) => item.dataset.locale));
      check(
        ticked.length === 1 && ticked[0] === language,
        `The language list in "${name}" ticks ${JSON.stringify(ticked)}, not "${language}"`
      );
    }
    await page.keyboard.press('Escape');
    await page.locator('[role="menu"]').waitFor({ state: 'detached' });
  };
}

// A cell by sheet address, the way the grid numbers its rows: B3 is cell(page, 2, 1).
export const cell = (page, row, col) =>
  page.locator(`[role="grid"] tbody tr[aria-rowindex="${row + 1}"] [role="gridcell"]`).nth(col);

// What a cell shows: the text it renders, which its title carries.
export const cellText = async (page, row, col) =>
  (await cell(page, row, col).getAttribute('title')) ?? '';

export const openPalette = async (page) => {
  await page.keyboard.press('Control+k');
  await page.locator(DIALOG).waitFor({ state: 'visible' });
};

// Every command has to be readable in full, on a phone as on a desktop, down to the last one.
export const paletteNamesWhole = async (page) => {
  const cut = await clippedTexts(page, '.og-command-label');
  check(cut.length === 0, `Command palette cuts off names: ${cut.join(', ')}`);
  // Twenty-plus commands exceed a phone's height, so the list scrolls natively once
  // the screen is its limit. Scrolled to the end, the last command must sit whole
  // inside the list — nothing is ever left half cut off below the cap.
  await page.evaluate(() => {
    const list = document.querySelector('[role="listbox"]');
    if (list) list.scrollTop = list.scrollHeight;
  });
  const hidden = await hiddenBelow(page, '[role="listbox"]', '[role="listbox"] [role="option"]:last-child');
  check(hidden === 0, `Command palette hides its last command by ${hidden}px`);
  await page.evaluate(() => {
    const list = document.querySelector('[role="listbox"]');
    if (list) list.scrollTop = 0;
  });
};

export const openShortcuts = async (page) => {
  await page.locator('button[aria-label="Help, keyboard shortcuts and formulas"]').click();
  await page.waitForSelector(DIALOG);
};

export const closePanel = async (page) => {
  await page.keyboard.press('Escape');
};

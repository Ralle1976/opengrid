/**
 * scripts/lib/conditionalG3Objections.mjs — buyer-veto objections BV-40 and BV-41
 * proving G3 Conditional Formatting end-to-end against the built production app.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS_DIR, check } from './harness.mjs';
import { cell, typeRows } from './grid.mjs';
import { selectCells } from './fill.mjs';
import { downloadFromClick } from './downloads.mjs';
import { importFile } from './fileProof.mjs';
import { exportAs } from './topBar.mjs';

const DIALOG = '[role="dialog"][aria-label="Conditional formatting"]';
const ADD_SHEET = 'button[aria-label="Add sheet"]';

async function openCondDialog(page) {
  await page.locator('[data-ribbon-tab="home"]').click();
  await page.locator('button[aria-label="Conditional"]').click();
  await page.locator(DIALOG).waitFor({ state: 'visible' });
}

async function closeCondDialog(page) {
  await page.keyboard.press('Escape');
  await page.locator(DIALOG).waitFor({ state: 'detached' });
}

async function waitCellBg(page, row, col, expectedRgb, negate = false) {
  await page.waitForFunction(
    ({ row, col, expectedRgb, negate }) => {
      const tr = document.querySelector(`[role="grid"] tbody tr[aria-rowindex="${row + 1}"]`);
      const td = tr?.querySelectorAll('[role="gridcell"]')[col];
      if (!td) return false;
      const bg = getComputedStyle(td).backgroundColor;
      return negate ? bg !== expectedRgb : bg === expectedRgb;
    },
    { row, col, expectedRgb, negate }
  );
}

/**
 * BV-40: Can the buyer apply between and dataBar rules, undo/redo cleanly,
 * export to .xlsx and re-import without losing the live rules?
 */
async function g3ConditionalRoundtrip(page) {
  await typeRows(page, 7, [
    [0, ['Metric', 'Amount', 'Tag']],
    [1, ['A', '10', 'Dup']],
    [2, ['B', '50', 'One']],
    [3, ['C', '90', 'dup']],
  ]);

  await selectCells(page, { row: 1, col: 8 }, { row: 3, col: 8 });
  await openCondDialog(page);
  const dialog = page.locator(DIALOG);
  await dialog.locator('.og-cond-field select').first().selectOption('dataBar');
  await dialog.getByRole('button', { name: 'Add rule' }).click();

  await dialog.locator('.og-cond-field select').first().selectOption('cellValue');
  await dialog.locator('.og-cond-field select').nth(1).selectOption('between');
  await dialog.locator('.og-cond-field input[type="text"]').nth(0).fill('40');
  await dialog.locator('.og-cond-field input[type="text"]').nth(1).fill('60');
  await dialog.locator('[role="radio"][aria-label="#FFF2CC"]').click();
  await dialog.getByRole('button', { name: 'Add rule' }).click();
  await closeCondDialog(page);

  await waitCellBg(page, 2, 8, 'rgb(255, 242, 204)');
  const barWidth = await cell(page, 3, 8)
    .locator('.og-cell-databar')
    .evaluate((el) => parseFloat(el.style.width || '0'));
  check(Math.abs(barWidth - 100) < 1, `Expected 100% data bar width on I4 (90), got ${barWidth}`);

  await page.locator('button[aria-label="Undo"]').click();
  await waitCellBg(page, 2, 8, 'rgb(255, 242, 204)', true);
  await page.locator('button[aria-label="Redo"]').click();
  await waitCellBg(page, 2, 8, 'rgb(255, 242, 204)');

  const xlsx = await downloadFromClick(page, () => exportAs(page, 'xlsx'));
  const xlsxPath = path.join(ARTIFACTS_DIR, 'conditional-g3.xlsx');
  fs.writeFileSync(xlsxPath, xlsx.bytes);
  await importFile(page, xlsxPath);
  await page.waitForSelector('text=$17,150.00');

  await waitCellBg(page, 2, 8, 'rgb(255, 242, 204)');
  const reimportedBar = await cell(page, 3, 8)
    .locator('.og-cell-databar')
    .evaluate((el) => parseFloat(el.style.width || '0'));
  check(
    Math.abs(reimportedBar - 100) < 1,
    `Re-imported .xlsx lost data bar on I4: got ${reimportedBar}`
  );

  return 'between, dataBar, Undo/Redo, and .xlsx export -> re-import preserved rules and rendering identically';
}

/**
 * BV-41: When a referenced cell on another sheet mutates, does the cross-sheet conditional
 * formatting rule on Sheet1 immediately recalculate and repaint?
 */
async function crossSheetCfLiveUpdates(page) {
  await page.locator(ADD_SHEET).click();
  const tabs = page.locator('[role="tab"]');
  const sheetCount = await tabs.count();
  const targetName = ((await tabs.nth(sheetCount - 1).locator('span').first().textContent()) ?? 'Sheet3').trim();
  await typeRows(page, 0, [[0, ['80']]]);

  await tabs.first().click();
  await typeRows(page, 8, [[0, ['90']]]);
  await selectCells(page, { row: 0, col: 8 });
  await openCondDialog(page);
  const dialog = page.locator(DIALOG);
  await dialog.locator('.og-cond-field select').first().selectOption('cellValue');
  await dialog.locator('.og-cond-field select').nth(1).selectOption('greaterThan');
  await dialog.locator('.og-cond-field input[type="text"]').first().fill(`=${targetName}!$A$1`);
  await dialog.locator('[role="radio"][aria-label="#E2EFDA"]').click();
  await dialog.getByRole('button', { name: 'Add rule' }).click();
  await closeCondDialog(page);

  await waitCellBg(page, 0, 8, 'rgb(226, 239, 218)');

  await tabs.nth(sheetCount - 1).click();
  await typeRows(page, 0, [[0, ['95']]]);
  await tabs.first().click();

  await waitCellBg(page, 0, 8, 'rgb(226, 239, 218)', true);

  return `cross-sheet CF rule >=${targetName}!$A$1 repainted live when ${targetName}!A1 changed from 80 to 95`;
}

export const CONDITIONAL_G3_OBJECTIONS = [
  {
    id: 'BV-40',
    objection: 'New G3 conditional formatting rules (between, dataBar, Undo/Redo) survive .xlsx roundtrip cleanly',
    run: g3ConditionalRoundtrip,
  },
  {
    id: 'BV-41',
    objection: 'Cross-sheet conditional formatting rules recalculate live when source cells on another sheet mutate',
    run: crossSheetCfLiveUpdates,
  },
];

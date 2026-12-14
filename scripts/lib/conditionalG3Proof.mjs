/**
 * scripts/lib/conditionalG3Proof.mjs — proves the G3 Conditional Formatting upgrade visually
 * across Desktop (1440x900) and Mobile (390x844): duplicate values, 2-color scale, signed
 * inline data bars, between bounds, cross-sheet formula threshold, and the Rule Manager UI.
 */
import { check } from './harness.mjs';
import { cell, typeRows } from './grid.mjs';
import { selectCells } from './fill.mjs';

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

/**
 * Builds a multi-sheet showcase tab with duplicate values (col A), 2-color scale (col B),
 * signed data bars (col C), and between + cross-sheet threshold rules (col D), then shoots
 * both the open Rule Manager UI and the live formatted multi-sheet grid.
 */
export async function conditionalG3Proof(page, shoot, prefix, label) {
  await page.locator(ADD_SHEET).click();
  const tabs = page.locator('[role="tab"]');
  await tabs.last().waitFor({ state: 'visible' });

  await typeRows(page, 0, [
    [0, ['Segment', 'Score', 'Delta', 'Target']],
    [1, ['Alpha', '92', '-25', '90']],
    [2, ['Beta', '65', '40', '55']],
    [3, ['alpha', '45', '85', '30']],
    [4, ['Gamma', '15', '120', '110']],
  ]);

  // 1) Duplicate values on A2:A5 (Alpha / alpha)
  await selectCells(page, { row: 1, col: 0 }, { row: 4, col: 0 });
  await openCondDialog(page);
  const dialog = page.locator(DIALOG);
  await dialog.locator('.og-cond-field select').first().selectOption('duplicateValues');
  await dialog.locator('[role="radio"][aria-label="#FCE4D6"]').click();
  await dialog.locator('.og-cond-check input[type="checkbox"]').check();
  await dialog.getByRole('button', { name: 'Add rule' }).click();
  await closeCondDialog(page);

  // 2) 2-colour scale on B2:B5 (Score)
  await selectCells(page, { row: 1, col: 1 }, { row: 4, col: 1 });
  await openCondDialog(page);
  await dialog.locator('.og-cond-field select').first().selectOption('colorScale');
  await dialog.getByRole('button', { name: 'Add rule' }).click();
  await closeCondDialog(page);

  // 3) Signed data bar on C2:C5 (Delta: -25..120)
  await selectCells(page, { row: 1, col: 2 }, { row: 4, col: 2 });
  await openCondDialog(page);
  await dialog.locator('.og-cond-field select').first().selectOption('dataBar');
  await dialog.getByRole('button', { name: 'Add rule' }).click();
  await closeCondDialog(page);

  // 4) Between 45..95 on D2:D5 + cross-sheet rule >= ='Operating Ledger'!$B$3*0.025 (105)
  await selectCells(page, { row: 1, col: 3 }, { row: 4, col: 3 });
  await openCondDialog(page);
  await dialog.locator('.og-cond-field select').first().selectOption('cellValue');
  await dialog.locator('.og-cond-field select').nth(1).selectOption('between');
  await dialog.locator('.og-cond-field input[type="text"]').nth(0).fill('45');
  await dialog.locator('.og-cond-field input[type="text"]').nth(1).fill('95');
  await dialog.locator('[role="radio"][aria-label="#FFF2CC"]').click();
  await dialog.getByRole('button', { name: 'Add rule' }).click();

  await dialog.locator('.og-cond-field select').first().selectOption('cellValue');
  await dialog.locator('.og-cond-field select').nth(1).selectOption('greaterOrEqual');
  await dialog
    .locator('.og-cond-field input[type="text"]')
    .first()
    .fill("='Operating Ledger'!$B$3*0.025");
  await dialog.locator('[role="radio"][aria-label="#E2EFDA"]').click();
  await dialog.getByRole('button', { name: 'Add rule' }).click();

  // Shoot Rule Manager open so all preview chips, ranges, priority controls, and fields are audited
  await shoot(page, `${prefix}cf-g3-manager`, DIALOG);
  await closeCondDialog(page);

  // Move focus to A1 cleanly so no active outline hides the top rows
  await cell(page, 0, 0).click();
  await page.waitForFunction(() => {
    const tr2 = document.querySelector('[role="grid"] tbody tr[aria-rowindex="2"]');
    const tr5 = document.querySelector('[role="grid"] tbody tr[aria-rowindex="5"]');
    if (!tr2 || !tr5) return false;
    const cells2 = tr2.querySelectorAll('[role="gridcell"]');
    const cells5 = tr5.querySelectorAll('[role="gridcell"]');
    return (
      getComputedStyle(cells2[0]).backgroundColor === 'rgb(252, 228, 214)' &&
      cells2[2].querySelector('.og-cell-databar')?.getAttribute('data-negative') === 'true' &&
      getComputedStyle(cells5[3]).backgroundColor === 'rgb(226, 239, 218)'
    );
  });

  const posBarWidth = await cell(page, 4, 2)
    .locator('.og-cell-databar')
    .evaluate((el) => parseFloat(el.style.width || '0'));
  check(posBarWidth > 75, `${label}: C5 (120) data bar width was ${posBarWidth}%, expected > 75%`);

  await shoot(page, `${prefix}cf-g3-grid`);
}

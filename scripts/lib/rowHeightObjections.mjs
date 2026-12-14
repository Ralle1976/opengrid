/**
 * scripts/lib/rowHeightObjections.mjs — what a buyer fears of a row's height: that a row can
 * only be made taller by rewriting a file, that a drag leaves a hundred steps to undo, that a
 * fitted row loses its text, and that the grid forgets the height on the next start.
 */
import { check } from './harness.mjs';
import { cell } from './grid.mjs';
import { LEDGER_TOTAL } from './sample.mjs';
import { dragRowBy, drawnHeight, rowOf } from './rowHeightProof.mjs';

const UNDO = 'button[aria-label="Undo"]';
const HANDLE = '.og-row-resize';

/**
 * BV-16: the handle on a row's head makes the row taller and the double click fits it to its
 * content, one drag is one step of the undo history, and the height survives a reload.
 */
async function rowsCanBeSized(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  // The height survives a reload only inside a kept workbook, and the workbook is kept
  // only when the user asks for it: the proof turns the keeping on the way a user does
  // before it relies on the reload.
  await page.locator('[data-privacy-keep]').click();
  await page.locator('.og-notice-text').waitFor({ state: 'visible' });
  await page.locator('.og-notice-dismiss').click();
  const before = await drawnHeight(page, 4);

  // The drag pulls the row taller; the content of it stays whole.
  await dragRowBy(page, 4, 36);
  const taller = await drawnHeight(page, 4);
  check(taller >= before + 30, `The drag left the row at ${taller}px, from ${before}px`);

  // One drag is one step of the history: a single undo puts the row back.
  await page.locator(UNDO).click();
  const undone = await drawnHeight(page, 4);
  check(
    Math.abs(undone - before) <= 1,
    `One undo left the row at ${undone}px instead of ${before}px`
  );

  // A double click on the handle fits the row to its content, which is one line of text.
  await dragRowBy(page, 4, 56);
  const again = await drawnHeight(page, 4);
  check(again >= before + 50, `The second drag left the row at ${again}px`);
  await page.locator(`${rowOf(4)} ${HANDLE}`).dblclick();
  const fitted = await drawnHeight(page, 4);
  check(fitted < again, `The fit left the row at ${fitted}px, not below ${again}px`);
  check(Math.abs(fitted - before) <= 2, `The fit left the row at ${fitted}px, not ${before}px`);

  // A row may not be pulled out of the grid: the drag stops at the smallest height.
  await dragRowBy(page, 4, -200);
  const smallest = await drawnHeight(page, 4);
  check(smallest >= 17, `The drag took the row down to ${smallest}px`);

  // The height belongs to the sheet: the next start finds the row as tall as it was left.
  await dragRowBy(page, 4, 40);
  const kept = await drawnHeight(page, 4);
  // The workbook is written a moment after it changed; the reload waits for that moment.
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector(LEDGER_TOTAL);
  const reloaded = await drawnHeight(page, 4);
  check(
    Math.abs(reloaded - kept) <= 2,
    `The reload drew the row at ${reloaded}px instead of the ${kept}px it was left at`
  );

  await cell(page, 2, 0).click();
  return `a drag makes a row taller (${Math.round(before)}px → ${Math.round(taller)}px), one undo puts it back, ${Math.round(kept)}px survive a reload, and a fit brings the row to its one line of text`;
}

export const ROW_HEIGHT_OBJECTIONS = [
  {
    id: 'BV-16',
    objection: 'A row can only be made taller by rewriting the file, and a drag would leave a step per pixel to undo',
    run: rowsCanBeSized,
  },
];

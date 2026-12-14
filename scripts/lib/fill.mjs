/**
 * scripts/lib/fill.mjs — the fill handle the way a user drives it: a selection, the square on
 * its corner, the band it previews while it is dragged, and what the release writes.
 */
import { check } from './harness.mjs';
import { cell, cellText, formulaBarValue } from './grid.mjs';

const GRID = '[role="grid"]';
export const HANDLE = '.og-fill-handle';
const PREVIEW = `${GRID} .is-fill-preview`;

/** The middle of a cell on screen. */
async function centre(page, row, col) {
  const box = await cell(page, row, col).boundingBox();
  check(box !== null, `Cell ${row + 1}/${col + 1} is not drawn`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Selects a block from one cell to another the way the keys do: a click, and one with Shift. */
export async function selectCells(page, from, to = from) {
  await cell(page, from.row, from.col).click();
  if (to !== from) await cell(page, to.row, to.col).click({ modifiers: ['Shift'] });
}

/** Where the fill handle is drawn: the square on the corner of the selection's last cell. */
export async function handleBox(page) {
  const box = await page.locator(HANDLE).first().boundingBox();
  check(box !== null, 'The selection shows no fill handle');
  return box;
}

/** Takes hold of the handle; the drag lasts until the mouse goes up, or Escape ends it. */
export async function grabHandle(page) {
  const box = await handleBox(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
}

/** Carries the dragged handle over a cell in steps, so every cell on the way is entered. */
export async function carryTo(page, row, col) {
  const { x, y } = await centre(page, row, col);
  await page.mouse.move(x, y, { steps: 8 });
}

/** The cells the band covers while the handle is dragged, as "row:col", counted from 0. */
export const previewCells = (page) =>
  page.locator(PREVIEW).evaluateAll((cells) =>
    cells.map((td) => {
      const tr = td.closest('tr');
      return `${Number(tr.getAttribute('aria-rowindex')) - 1}:${[...tr.querySelectorAll('[role="gridcell"]')].indexOf(td)}`;
    })
  );

/**
 * Waits until the band covers exactly the given cells ("row:col", counted from 0). None at all
 * waits for the band to be gone.
 */
export async function waitForPreview(page, cells) {
  const wanted = [...cells].sort().join();
  for (const until = Date.now() + 3000; ; await page.waitForTimeout(50)) {
    const shown = [...(await previewCells(page))].sort().join();
    if (shown === wanted) return;
    if (Date.now() > until) {
      throw new Error(`The band covers "${shown}" instead of "${wanted}"`);
    }
  }
}

/** Drags the handle of the selected cells over the cell `target` and lets go. */
export async function fillTo(page, target) {
  await grabHandle(page);
  await carryTo(page, target.row, target.col);
  await page.mouse.up();
}

/** What the formula bar shows for each of the cells, read one cell at a time. */
export async function inputsOf(page, addresses) {
  const inputs = [];
  for (const { row, col } of addresses) {
    await cell(page, row, col).click();
    inputs.push(await formulaBarValue(page));
  }
  return inputs;
}

/** What one column shows on the given rows, read one cell at a time. */
export async function textsIn(page, col, rows) {
  const texts = [];
  for (const row of rows) texts.push(await cellText(page, row, col));
  return texts;
}

/** The size the open sheet is drawn with: its rows, and the cells one of its rows holds. */
export const sheetSize = (page) =>
  page.evaluate(
    (grid) => ({
      rows: Number(document.querySelector(grid).getAttribute('aria-rowcount')),
      cols: document.querySelector(`${grid} tbody tr`)?.querySelectorAll('[role="gridcell"]').length ?? 0,
    }),
    GRID
  );

/** How many cells one row of the grid is drawn with; a cell covered by a merge is not drawn. */
export const cellsInRow = (page, row) =>
  page.evaluate(
    ({ grid, row }) =>
      document.querySelectorAll(`${grid} tbody tr[aria-rowindex="${row + 1}"] [role="gridcell"]`).length,
    { grid: GRID, row }
  );

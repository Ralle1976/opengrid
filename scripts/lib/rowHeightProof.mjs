/**
 * scripts/lib/rowHeightProof.mjs — the height of a row in the visual proof: a row pulled
 * taller by the handle on its head, its content whole, and one undo taking the drag back.
 */
import { check } from './harness.mjs';
import { cellText } from './grid.mjs';

// `aria-rowindex` counts from one, so sheet row 4 is the fifth row of the table.
export const rowOf = (index) => `[role="grid"] tbody tr[aria-rowindex="${index + 1}"]`;
const HANDLE = '.og-row-resize';

/** One drag of a row's handle, from where it is to `by` pixels further down. */
export async function dragRowBy(page, index, by) {
  const handle = page.locator(`${rowOf(index)} ${HANDLE}`);
  const box = await handle.boundingBox();
  check(box !== null, `Row ${index} carries no handle on its head`);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + by, { steps: 8 });
  await page.mouse.up();
}

/** The height the grid draws a row at. */
export async function drawnHeight(page, index) {
  const box = await page.locator(rowOf(index)).boundingBox();
  check(box !== null, `Row ${index} is not drawn`);
  return box.height;
}

/**
 * The proof of the row height. `shoot` takes the pictures; `prefix` and `stage` name them.
 * The sheet it works on is the clean sample the caller loads before it.
 */
export async function rowHeightProof(page, shoot, prefix, stage) {
  const before = await drawnHeight(page, 4);
  const text = await cellText(page, 4, 1);
  check(text !== '', `${stage}: the sample cell B5 is empty, so the taller row proves nothing`);

  await dragRowBy(page, 4, 34);
  const after = await drawnHeight(page, 4);
  check(after >= before + 28, `${stage}: the drag left the row at ${after}px, from ${before}px`);
  await shoot(page, `${prefix}row-height-drag`);

  // The whole drag is one step of the history, however many moves it took.
  await page.keyboard.press('Control+z');
  const undone = await drawnHeight(page, 4);
  check(
    Math.abs(undone - before) <= 1,
    `${stage}: one undo left the row at ${undone}px instead of ${before}px`
  );

  // A double click on the handle fits the row to its content again.
  await dragRowBy(page, 4, 52);
  const taller = await drawnHeight(page, 4);
  check(taller >= before + 44, `${stage}: the second drag left the row at ${taller}px`);
  const handle = page.locator(`${rowOf(4)} ${HANDLE}`);
  await handle.dblclick();
  const fitted = await drawnHeight(page, 4);
  check(fitted < taller, `${stage}: the fit left the row at ${fitted}px, not below ${taller}px`);
  check((await cellText(page, 4, 1)) === text, `${stage}: the height cost the row its text`);
}

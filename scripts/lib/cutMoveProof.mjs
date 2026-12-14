/**
 * scripts/lib/cutMoveProof.mjs — the move of a cut in the visual proof: a block that waits for
 * its paste under the marching outline, and the sheet after the paste, with the landing full
 * and the source empty.
 */
import { check } from './harness.mjs';
import { cell, cellTexts, typeRows, waitForCellClass, waitForCellText } from './grid.mjs';

// The block sits below the sample ledger, in rows no other proof writes into.
const ROW = 14;
const COL = 1;
const BLOCK = [
  [ROW, ['a', 'b']],
  [ROW + 1, ['c', 'd']],
];

/** The weight a cell's text is drawn at: a bold cell is drawn at 600. */
export const fontWeight = (page, row, col) =>
  cell(page, row, col).evaluate((td) => getComputedStyle(td).fontWeight);

/**
 * What the two rows of the block show from column `from` on, `width` cells wide; an empty
 * cell is a dot.
 */
export async function blockFrom(page, from, width) {
  const texts = await cellTexts(page, ROW + 2, from + width);
  return BLOCK.map(([row]) =>
    (texts[row] ?? []).slice(from, from + width).map((text) => text || '.').join(' ')
  );
}

/** Types the block into the sheet, cuts it, and waits until the grid has drawn the outline of the cut. */
export async function cutBlock(page) {
  await typeRows(page, COL, BLOCK);
  await cell(page, ROW, COL).click();
  await cell(page, ROW + 1, COL + 1).click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+x');
  await waitForCellClass(page, ROW, COL, 'is-cut-source');
}

/**
 * The proof of the move. `shoot` takes the pictures; `prefix` and `stage` name them.
 * The block is home again when the proof ends.
 */
export async function cutMoveProof(page, shoot, prefix, stage) {
  await cutBlock(page);

  // The cut keeps its cells until a paste moves them.
  const kept = await blockFrom(page, COL, 2);
  check(
    kept.join('|') === 'a b|c d',
    `${stage}: the cut took "${kept.join(' / ')}" off its source instead of keeping it`
  );
  // The outline pulses; the picture takes it as it stands still, the way a reduced-motion setting shows it.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await shoot(page, `${prefix}cut-waits`);
  await page.emulateMedia({ reducedMotion: null });

  // One column to the left the landing reaches into the source, and every cell survives it.
  await cell(page, ROW, COL - 1).click();
  await page.keyboard.press('Control+v');
  await waitForCellText(page, ROW, COL - 1, 'a');
  const moved = await blockFrom(page, COL - 1, 3);
  check(
    moved.join('|') === 'a b .|c d .',
    `${stage}: the block moved beside its own source as "${moved.join(' / ')}"`
  );
  await shoot(page, `${prefix}cut-moved`);

  // The move is one step: one undo brings the block home.
  await page.keyboard.press('Control+z');
  await waitForCellText(page, ROW, COL - 1, '');
  const home = await blockFrom(page, COL - 1, 3);
  check(home.join('|') === '. a b|. c d', `${stage}: one undo left "${home.join(' / ')}"`);
}

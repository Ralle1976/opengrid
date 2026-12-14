/**
 * scripts/lib/sample.mjs — the sample workbook under test: what the formula bar shows for it,
 * and the reference engine's second opinion on what the grid renders.
 */
import { check } from './harness.mjs';
import { cellText, cellTexts, readRawInputs, rowsFrom } from './grid.mjs';
import { address, buildReference, disagreements } from './reference.mjs';

export const LEDGER = 'Operating Ledger';
export const LEDGER_TOTAL = 'text=$17,150.00';
// The used range of each sample sheet.
export const SAMPLE = [
  { tab: LEDGER, rows: 10, cols: 6 },
  { tab: 'Summary', rows: 6, cols: 3 },
];

export const openSheet = (page, tab) => page.locator('[role="tab"]', { hasText: tab }).click();

/** The raw inputs of every sample cell, one sheet after the other, straight from the formula bar. */
export async function readSample(page) {
  const raw = [];
  for (const { tab, rows, cols } of SAMPLE) {
    await openSheet(page, tab);
    raw.push(await readRawInputs(page, rows, cols));
  }
  return raw;
}

/** The reference engine fed with the raw inputs the formula bar showed. */
export const referenceOf = (raw) =>
  buildReference(SAMPLE.map((sheet, index) => ({ name: sheet.tab, rows: raw[index] })));

/** Every rendered cell of the given sheets against the reference engine. */
export async function checkAgainstEngine(page, reference, sheets) {
  for (const { tab, rows, cols, sheet } of sheets) {
    await openSheet(page, tab);
    const problems = disagreements(await cellTexts(page, rows, cols), reference, sheet, rows, cols);
    check(
      problems.length === 0,
      `${tab} disagrees with the reference engine:\n      ${problems.slice(0, 6).join('\n      ')}`
    );
  }
}

/** Checks that the given cells show the expected texts, one after the other. */
export async function expectCells(page, cells, when) {
  for (const [row, col, expected] of cells) {
    const shown = await cellText(page, row, col);
    check(shown === expected, `${when}: ${address(row, col)} shows "${shown}" instead of "${expected}"`);
  }
}

/** Checks that the given rows show the expected texts from a column on, one after the other. */
export async function expectRows(page, col, rows, when) {
  const shown = await rowsFrom(page, col, rows);
  for (const [at, [row, texts]] of rows.entries()) {
    check(
      JSON.stringify(shown[at]) === JSON.stringify(texts),
      `${when}: row ${row + 1} from column ${col + 1} shows ${JSON.stringify(shown[at])} instead of ${JSON.stringify(texts)}`
    );
  }
}

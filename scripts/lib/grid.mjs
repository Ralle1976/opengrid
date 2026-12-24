/**
 * scripts/lib/grid.mjs — reading and editing the grid the way a user does: cells are addressed by
 * sheet position, and what a cell "shows" is the text it renders.
 */
export const ERROR_PREFIX = 'Formula error: ';

const ROWS = '[role="grid"] tbody tr';
const FORMULA_BAR = 'input[aria-label="Formula or cell value"]';

/** Selector for a rendered cell by sheet coordinates, independent of merged/hidden gaps. */
const cellSelector = (row, col) => `${ROWS}[aria-rowindex="${row + 1}"] [role="gridcell"][data-col="${col}"]`;

/** A cell by sheet address, the way the grid numbers its rows: B3 is cell(page, 2, 1). */
export const cell = (page, row, col) => page.locator(cellSelector(row, col));

/** The text a cell shows; the tooltip prefix of a formula error is cut off. */
export async function cellText(page, row, col) {
  return (await cell(page, row, col).getAttribute('title'))?.replace(ERROR_PREFIX, '') ?? '';
}

/**
 * The grid draws a write a few frames after the key or click that made it, so a read taken
 * straight after the key can still show the sheet as it was. These wait for the cell to show it,
 * and say which cell kept them waiting when it never does.
 */
const named = (row, col) => {
  let letters = '';
  for (let c = col; c >= 0; c = Math.floor(c / 26) - 1) letters = String.fromCharCode(65 + (c % 26)) + letters;
  return `${letters}${row + 1}`;
};

async function until(page, test, arg, what) {
  try {
    await page.waitForFunction(test, arg);
  } catch {
    throw new Error(`${what}: the cell never showed it`);
  }
}

/**
 * Waits until a cell shows a text; an empty cell shows an empty one, and an error the sign it
 * shows. The test runs in the page, where no constant of this file exists: the prefix travels as
 * an argument.
 */
export const waitForCellText = (page, row, col, text) =>
  until(
    page,
    ({ selector, text, prefix }) =>
      (document.querySelector(selector)?.getAttribute('title')?.replace(prefix, '') ?? '') === text,
    { selector: cellSelector(row, col), text, prefix: ERROR_PREFIX },
    `${named(row, col)} was to show "${text}"`
  );

/** The figure a cell shows, read without the signs of its format. */
export const figureOf = (text) => Number(text.replace(/[^0-9.\-]/g, ''));

/** Waits until a cell shows a figure, whatever format it wears: a new cell wears another than its neighbours. */
export const waitForCellFigure = (page, row, col, figure) =>
  until(
    page,
    ({ selector, figure, prefix }) => {
      const text = document.querySelector(selector)?.getAttribute('title')?.replace(prefix, '') ?? '';
      return text !== '' && Number(text.replace(/[^0-9.\-]/g, '')) === figure;
    },
    { selector: cellSelector(row, col), figure, prefix: ERROR_PREFIX },
    `${named(row, col)} was to show ${figure}`
  );

/** Waits until a cell carries a class, the way a cut marks the cells of its source. */
export const waitForCellClass = (page, row, col, className) =>
  until(
    page,
    ({ selector, className }) => document.querySelector(selector)?.classList.contains(className) ?? false,
    { selector: cellSelector(row, col), className },
    `${named(row, col)} was to carry "${className}"`
  );

/** Waits until a cell is drawn bold, which the toolbar does a few frames after its click. */
export const waitForBold = (page, row, col) =>
  until(
    page,
    ({ selector }) => {
      const td = document.querySelector(selector);
      return td !== undefined && td !== null && getComputedStyle(td).fontWeight === '600';
    },
    { selector: cellSelector(row, col) },
    `${named(row, col)} was to be drawn bold`
  );

/** What the formula bar shows for the active cell: the raw input, a formula with its "=". */
export const formulaBarValue = (page) => page.locator(FORMULA_BAR).inputValue();

/** Types into a cell and commits with Enter, which moves the cursor down like in every spreadsheet. */
export async function typeIntoCell(page, row, col, text) {
  await cell(page, row, col).click();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}

/** Types rows of text into the sheet from one column on: a row is its position and its texts. */
export async function typeRows(page, col, rows) {
  for (const [row, texts] of rows) {
    for (const [at, text] of texts.entries()) await typeIntoCell(page, row, col + at, text);
  }
}

/** What rows show from one column on, each as wide as the texts it was typed with. */
export async function rowsFrom(page, col, rows) {
  const width = Math.max(...rows.map(([, texts]) => texts.length));
  const shown = await cellTexts(page, Math.max(...rows.map(([row]) => row)) + 1, col + width);
  return rows.map(([row]) => (shown[row] ?? []).slice(col, col + width));
}

/**
 * Where the cursor is, read from the grid itself: { row, col }, counted from 0. The numbers are the
 * sheet's, not the view's: behind a hidden column the third of the sheet is the second one rendered.
 */
export function activeCell(page) {
  return page.evaluate(() => {
    const el = document.querySelector('.og-cell.is-active');
    if (!el) return null;
    const dataRow = el.getAttribute('data-row');
    const dataCol = el.getAttribute('data-col');
    if (dataRow !== null && dataCol !== null) {
      return { row: Number(dataRow), col: Number(dataCol) };
    }
    const row = el.closest('tr');
    if (!row) return null;
    return {
      row: Number(row.getAttribute('aria-rowindex')) - 1,
      col: [...row.querySelectorAll('[role="gridcell"]')].indexOf(el),
    };
  });
}

/**
 * The column the cursor stands on, the way the view counts it: over the cells the grid renders.
 * The row of a frozen column stays in the row it belongs to, so a hidden column is the only one
 * that makes the sheet's column and the view's column differ. A merged block counts as the one
 * cell it is drawn as, so behind it the view's column is smaller than the sheet's.
 */
export function placed(page) {
  return page.evaluate(() => {
    const el = document.querySelector('.og-cell.is-active');
    const row = el?.closest('tr');
    if (!el || !row) return -1;
    return [...row.querySelectorAll('[role="gridcell"]')].indexOf(el);
  });
}

/** The texts of a rectangle at the top of the sheet, in one read; rows the grid has not rendered stay empty. */
export function cellTexts(page, rows, cols) {
  return page.evaluate(
    ({ rows, cols }) => {
      const out = Array.from({ length: rows });
      for (const tr of document.querySelectorAll('[role="grid"] tbody tr')) {
        const r = Number(tr.getAttribute('aria-rowindex')) - 1;
        if (r < rows) {
          const line = Array(cols).fill('');
          for (const td of tr.querySelectorAll('[role="gridcell"]')) {
            const c = Number(td.getAttribute('data-col'));
            if (Number.isInteger(c) && c >= 0 && c < cols) line[c] = td.getAttribute('title') ?? '';
          }
          out[r] = line;
        }
      }
      return out;
    },
    { rows, cols }
  );
}

/** The raw input of every cell in a rectangle, read one cell at a time from the formula bar. */
export async function readRawInputs(page, rows, cols) {
  const grid = [];
  for (let r = 0; r < rows; r++) {
    const line = [];
    for (let c = 0; c < cols; c++) {
      await cell(page, r, c).click();
      line.push(await formulaBarValue(page));
    }
    grid.push(line);
  }
  return grid;
}

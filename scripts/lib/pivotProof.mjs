/**
 * scripts/lib/pivotProof.mjs — the pivot of the wave: the form that opens over the block around
 * the active cell, the sheet it builds with its totals, and the refusal when the source is wrong.
 * Beside them the notices of the files: an export that keeps the formulas that reach out of the
 * workbook as text, and an import that marks the same cells the same way.
 */
import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';
import { ARTIFACTS_DIR, check, hiddenBelow, standsInside } from './harness.mjs';
import { cell, typeRows } from './grid.mjs';
import { selectCells } from './fill.mjs';
import { downloadFromClick } from './downloads.mjs';
import { importFile } from './fileProof.mjs';
import { exportAs, loadSample } from './topBar.mjs';

const DIALOG = '[role="dialog"][aria-label="Pivot Table"]';
const LIST = '.pivot-dialog__field-list';
const ITEM = '.pivot-dialog__field-item';
const ADD_MENU = '.pivot-dialog__add-menu-list';
const FOOTER = '.pivot-dialog__footer';
const REFUSAL = '.pivot-dialog__refusal';
const NOTICE = '.og-notice-text';
export const DATA_COL = 7;

// The block the pivot reads: a header row and five figures, at column H, beside the ledger.
export const DATA = [
  [0, ['Product', 'Region', 'Month', 'Amount']],
  [1, ['Apple', 'North', 'Jan', '100']],
  [2, ['Apple', 'South', 'Jan', '120']],
  [3, ['Pear', 'North', 'Jan', '80']],
  [4, ['Pear', 'South', 'Feb', '90']],
  [5, ['Apple', 'North', 'Feb', '110']],
];

/** Opens the Pivot form: via the More menu on phones or the Insert ribbon tab on desktop. */
export async function openForm(page) {
  const phone = await page.evaluate(() => window.innerWidth <= 767);
  if (phone) {
    await page.locator('[data-menu="more"]').click();
    await page.locator('[role="menu"] [data-pivot="insert"]').click();
  } else {
    await page.locator('[data-ribbon-tab="insert"]').click();
    await page.locator('.og-ribbon-strip [data-pivot="insert"]').click();
  }
  await page.locator(DIALOG).waitFor({ state: 'visible' });
}

/** Adds the field `name` to the list `title` (Rows, Columns, Values) through its list of fields. */
export async function addField(page, title, name) {
  const list = page.locator(LIST, { hasText: title });
  await list.locator('button[aria-label="add"]').click();
  await page.locator(`${ADD_MENU} [role="option"]`, { hasText: name }).click();
  await list.locator(ITEM, { hasText: name }).waitFor({ state: 'visible' });
}

/** Ticks the two switches of the totals so the sheet shows the totals row and column. */
async function tickTotals(page) {
  const dialog = page.locator(DIALOG);
  for (const name of ['Row totals', 'Column totals']) {
    await dialog.getByRole('checkbox', { name }).check();
  }
}

/**
 * Opens the form over the block around the active cell and fills it the way every proof of the
 * pivot does: Rows Product, Columns Month, Values Amount summed, both totals on. Leaves it open.
 */
export async function fillForm(page) {
  // The form opens over the block around the active cell, with its source given already.
  await typeRows(page, DATA_COL, DATA);
  // The command reads what is marked: the block from its first to its last cell, as a user drags it.
  await selectCells(page, { row: 0, col: DATA_COL }, { row: 5, col: DATA_COL + 3 });
  await openForm(page);
  const source = await page.locator('#pivot-source').inputValue();
  check(
    source.endsWith('!H1:K6'),
    `The form opens with the source "${source}" instead of the block around the active cell`
  );
  await addField(page, 'Rows', 'Product');
  await addField(page, 'Columns', 'Month');
  await addField(page, 'Values', 'Amount');
  await tickTotals(page);
}

/**
 * Shoots the filled form and holds it to what a phone asks of it: the form stands taller than a
 * phone's window, which has neither an Escape key nor a scrollbar to say so, so the end of the
 * form — its row of buttons — keeps its place at the lower edge of the box that scrolls.
 */
export async function shootForm(page, shoot, prefix) {
  await shoot(page, `${prefix}pivot-dialog`, DIALOG);
  const below = await hiddenBelow(page, DIALOG, FOOTER);
  check(below === 0, `The form's buttons stand ${below}px below its box (${prefix || 'desktop'} pictures)`);
}

/**
 * Types a source that names no sheet into the open form and shoots the refusal. Nothing builds,
 * and the sentence that says why stands inside the box, beside the button it stops.
 */
export async function shootRefused(page, shoot, prefix) {
  await page.locator('#pivot-source').fill('Nothing!A1:B2');
  const refusal = page.locator(REFUSAL);
  await refusal.waitFor({ state: 'visible' });
  const said = (await refusal.textContent()) ?? '';
  check(
    said === 'The source must be given as "SheetName!Range" (e.g. Data!A1:F8).',
    `A wrong source is refused with "${said}"`
  );
  const insert = page.getByRole('button', { name: 'Create pivot table' });
  check((await insert.getAttribute('disabled')) !== null, 'A refused pivot leaves the button that builds it enabled');
  check(
    await standsInside(page, DIALOG, REFUSAL),
    `The refusal of a wrong source stands outside the form's box (${prefix || 'desktop'} pictures)`
  );
  await shoot(page, `${prefix}pivot-refused`, DIALOG);
}

/**
 * The pivot and the file notices, shot at the width the page stands at; `prefix` names the
 * pictures the way the other proofs do. Starts from the clean sample and leaves the workbook
 * on it again.
 */
export async function pivotProof(page, shoot, prefix = '') {
  const said = [];

  await fillForm(page);
  await shootForm(page, shoot, prefix);

  // The form builds a sheet of its own, and the sheet holds the totals row and column.
  await page.getByRole('button', { name: 'Create pivot table' }).click();
  await page.waitForSelector('[role="tab"]:has-text("Pivot")');
  await page.locator('[role="grid"]').getByText('Total', { exact: true }).first().waitFor({ state: 'visible' });
  // The grid of the new sheet still stands where the source was typed; a click on its first
  // cell brings the pivot with its totals back into the picture before the shot.
  await cell(page, 0, 0).click();
  await shoot(page, `${prefix}pivot-sheet`);

  // A source that names no sheet of the workbook is refused with a sentence, and nothing builds.
  // The command opens over a marking again — here any block of the sheet it stands on.
  await selectCells(page, { row: 0, col: 0 }, { row: 1, col: 1 });
  await openForm(page);
  await shootRefused(page, shoot, prefix);
  await page.keyboard.press('Escape');
  await page.locator(DIALOG).waitFor({ state: 'detached' });

  // The export keeps the formulas that reach out of the workbook as text, and says so before
  // the file lands: one hyperlink formula typed into the ledger is enough.
  await loadSample(page);
  await cell(page, 2, 1).click();
  await page.keyboard.type('=HYPERLINK("https://example.invalid", "go")');
  await page.keyboard.press('Enter');
  // The export hangs in the bar on a desktop and in the export list on a phone.
  const download = downloadFromClick(page, () => exportAs(page, 'xlsx'));
  const held = page.locator(NOTICE);
  await held.waitFor({ state: 'visible' });
  const exportSaid = (await held.textContent()) ?? '';
  // One cell was typed, so the notice counts one cell and speaks of one formula.
  check(
    exportSaid.includes('1 cell holds a formula that reaches out of the workbook'),
    `The secured export says "${exportSaid}" instead of what it kept out`
  );
  await shoot(page, `${prefix}export-safe-formula`);
  check((await download).name.endsWith('.xlsx'), 'The secured export handed no XLSX file over');
  await page.locator('.og-notice-dismiss').click();

  // The import marks the same cells: a file made elsewhere holds a formula that fetches from
  // the network, and the grid keeps it as text and says so.
  const markedPath = path.join(ARTIFACTS_DIR, 'marked-import.xlsx');
  fs.writeFileSync(markedPath, markedImportFile());
  await importFile(page, markedPath);
  await held.waitFor({ state: 'visible' });
  const importSaid = (await held.textContent()) ?? '';
  check(
    importSaid.includes('kept as text'),
    `The marked import says "${importSaid}" instead of what it kept as text`
  );
  await shoot(page, `${prefix}import-unsafe-formula`);
  await page.locator('.og-notice-dismiss').click();
  await loadSample(page);

  said.push(
    `${prefix || 'desktop'}: the form over the block, the sheet with its totals, the refusal of a wrong source, the export that keeps the reaching formulas as text, and the import that marks them`
  );
  return said.join('; ');
}

/** An XLSX file made elsewhere: a table whose first cell fetches from the network. */
function markedImportFile() {
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Note', 'Figure', 'Fetched'],
    ['plain', 7, 0],
    ['more', 8, 0],
  ]);
  sheet.C1.f = 'WEBSERVICE("http://example.invalid/ping")';
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Notes');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
}

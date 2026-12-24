/**
 * scripts/lib/fileObjections.mjs — what a buyer does next: find the export in the command palette,
 * open the downloads in another spreadsheet, and keep a page that answers while it exports.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS_DIR, check } from './harness.mjs';
import { ERROR_PREFIX, activeCell, cell, cellTexts } from './grid.mjs';
import { downloadFromClick, longTasks, longest, watchLongTasks, zipEntry } from './downloads.mjs';
import { buildReference, rawInputsFromWorkbook } from './reference.mjs';
import { checkCsv, checkOds, checkXlsx } from './fileChecks.mjs';
import {
  LEDGER,
  LEDGER_TOTAL,
  SAMPLE,
  checkAgainstEngine,
  openSheet,
  readSample,
  referenceOf,
} from './sample.mjs';
import { PALETTE, SEARCH, commandLabels } from './palette.mjs';

const EXPORTS = [
  {
    label: 'Export Workbook as Excel (.xlsx)',
    extension: 'xlsx',
    button: 'button[title="Export workbook as XLSX"]',
  },
  {
    label: 'Export Workbook as OpenDocument (.ods)',
    extension: 'ods',
    button: 'button[title*="ODS"]',
  },
  {
    label: 'Export Active Sheet as CSV (.csv)',
    extension: 'csv',
    button: 'button[title="Export active sheet as CSV"]',
  },
];

// Measured in headless Chromium on the development machine: the sample exports offer their file in
// under 250ms without one long task, a 2,000 x 8 workbook in under 350ms with tasks under 100ms. The
// budgets leave room for a slower machine and still catch a freeze a user would notice.
const DOWNLOAD_BUDGET_MS = 5_000;
const LONG_TASK_BUDGET_MS = 1_000;
const RESPONSIVE_BUDGET_MS = 1_000;
const SCALE_ROWS = 2_000;

/** BV-04: the palette offers the exports first, and they run from there. */
async function paletteOffersExports(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  await page.keyboard.press('Control+k');
  const every = await commandLabels(page);
  const places = EXPORTS.map((entry) => every.indexOf(entry.label));
  check(
    places.every((place, i) => place >= 0 && place < 6 && (i === 0 || place > places[i - 1])),
    `Without a query the exports sit at ${places.join(', ')}: ${every.join(' | ')}`
  );
  await page.locator(SEARCH).fill('export');
  const hits = await commandLabels(page);
  check(
    JSON.stringify(hits) === JSON.stringify(EXPORTS.map((entry) => entry.label)),
    `"export" offers ${hits.join(' | ')}`
  );
  await page.locator(SEARCH).fill('xlsx');
  const excel = await commandLabels(page);
  check(
    excel.includes(EXPORTS[0].label) && excel.every((label) => /xlsx/i.test(label)),
    `"xlsx" offers ${excel.join(' | ')}`
  );

  // Every export runs from the palette and hands the browser a file of its format.
  const files = {};
  for (const entry of EXPORTS) {
    // The palette closes after each command, as it should.
    if (!(await page.locator(PALETTE).isVisible())) await page.keyboard.press('Control+k');
    await page.locator(SEARCH).fill(entry.label);
    const file = await downloadFromClick(page, () =>
      page.locator('[role="option"]', { hasText: entry.label }).first().click()
    );
    check(file.name.endsWith(`.${entry.extension}`), `The palette's export offered "${file.name}"`);
    check(!(await page.locator(PALETTE).isVisible()), 'The palette stays open after running a command');
    files[entry.extension] = file;
  }
  files.csv.sheet = await page.locator('[role="tab"][aria-selected="true"]').innerText();
  const ranks = places.map((place) => place + 1).join(', ');
  return {
    files,
    evidence: `"export" offers exactly Excel, OpenDocument and CSV in that order; "xlsx" leaves ${excel.length} commands with the Excel export among them; without a query they are commands ${ranks}; all three run from the palette`,
  };
}

/** BV-05: the downloads open as the workbook that was on screen. */
async function downloadsAreWorkbooks(page, files) {
  check(files, 'Nothing was downloaded: the palette objection failed first');
  const raw = await readSample(page);
  const reference = referenceOf(raw);
  const tabNames = await page.locator('[role="tab"]').allInnerTexts();
  const expected = { tabNames, raw };

  const xlsx = checkXlsx(files.xlsx.bytes, expected);
  const ods = checkOds(files.ods.bytes, expected);
  const sheet = SAMPLE.find((entry) => entry.tab === files.csv.sheet);
  check(sheet, `The CSV was exported from "${files.csv.sheet}", a sheet the sample does not have`);
  // The sheet the .csv came from, as it stands on the screen: the file has to carry it.
  await openSheet(page, sheet.tab);
  const shown = (await cellTexts(page, sheet.rows, sheet.cols)).map((line) =>
    line.map((text) => text.replace(ERROR_PREFIX, ''))
  );
  checkCsv(files.csv.bytes, shown, reference, reference.sheet(sheet.tab), sheet.rows, sheet.cols);
  // Left alone with each file, the reference engine has to reproduce what the grid showed.
  for (const book of [xlsx.book, ods.book]) {
    const replay = buildReference(rawInputsFromWorkbook(book));
    await checkAgainstEngine(
      page,
      replay,
      SAMPLE.map((entry) => ({ ...entry, sheet: replay.sheet(entry.tab) }))
    );
  }

  // The filter and the rules of the sheet travel in the downloads as well.
  const features = await featuresTravelInTheFiles(page);

  // What went out comes back in.
  const input = page.locator('input[type="file"]');
  for (const { extension } of EXPORTS) {
    const copy = path.join(ARTIFACTS_DIR, `veto-${extension}.${extension}`);
    fs.writeFileSync(copy, files[extension].bytes);
    await input.setInputFiles(copy);
    await page.waitForFunction(
      (title) => document.querySelector('input[aria-label="Workbook title"]')?.value === title,
      `veto-${extension}`
    );
    // A CSV round trip carries values only, so the total comes back without its format.
    await page.waitForSelector(extension === 'csv' ? '[role="gridcell"][title="17150"]' : LEDGER_TOTAL);
  }
  const cells = raw.reduce((sum, rows) => sum + rows.flat().filter((input) => input !== '').length, 0);
  return `.xlsx and .ods each carry ${xlsx.formulas} formulas and ${cells} cells under their sheet names, and the reference engine replays both; .csv equals the values of "${files.csv.sheet}"; all three open again; ${features}`;
}

/**
 * The auto-filter and the rules of the sheet are put on through the interface, and the
 * files that come out of it carry both - the criteria of the filter, the rows it hides
 * and the rules with the colours they paint.
 */
async function featuresTravelInTheFiles(page) {
  // The checks before read one sheet after the other and leave the last one open.
  await openSheet(page, LEDGER);
  // The cursor stands in the status column of the ledger.
  await cell(page, 2, 5).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator('button[aria-label="Filter"]').click();
  // The list of the status column opens in its head cell; the lines that are over budget go.
  await page.locator('.og-filter-button').nth(5).click();
  await page.getByLabel('Over', { exact: true }).click();
  await page.keyboard.press('Escape');

  // A rule over the planned amounts paints the lines that pass it.
  await cell(page, 2, 1).click();
  await page.locator('[data-ribbon-tab="home"]').click();
  await page.locator('button[aria-label="Conditional"]').click();
  await page.locator('.og-cond-panel input').first().fill('4000');
  // A colour is a swatch of the fill row, named by its hex value.
  await page.locator('.og-cond-panel [role="radio"][aria-label="#FFF2CC"]').click();
  await page.getByRole('button', { name: 'Add rule' }).click();
  await page.keyboard.press('Escape');

  const files = {};
  for (const entry of EXPORTS.slice(0, 2)) {
    files[entry.extension] = await downloadFromClick(page, () =>
      page.locator(entry.button).click()
    );
  }

  const sheet = zipEntry(files.xlsx.bytes, 'xl/worksheets/sheet1.xml');
  check(sheet?.includes('<autoFilter'), 'The .xlsx download lost the auto-filter of the sheet');
  check(
    sheet?.includes('<filterColumn'),
    'The .xlsx download lost the values the filter lets through'
  );
  check(
    sheet?.includes('hidden="1"'),
    'The .xlsx download lost the rows the filter hides'
  );
  check(
    sheet?.includes('<conditionalFormatting'),
    'The .xlsx download lost the conditional formatting of the sheet'
  );
  check(
    zipEntry(files.xlsx.bytes, 'xl/styles.xml')?.includes('<dxf>'),
    'The .xlsx download lost the colours the rules paint'
  );

  const content = zipEntry(files.ods.bytes, 'content.xml');
  check(content?.includes('<table:database-range'), 'The .ods download lost the auto-filter of the sheet');
  check(
    content?.includes('<table:filter-condition'),
    'The .ods download lost the values the filter lets through'
  );
  check(
    content?.includes('table:visibility="filter"'),
    'The .ods download lost the rows the filter hides'
  );
  check(
    content?.includes('<calcext:conditional-formats>'),
    'The .ods download lost the conditional formatting of the sheet'
  );
  check(
    zipEntry(files.ods.bytes, 'styles.xml')?.includes('OpenGridCond'),
    'The .ods download lost the colours the rules paint'
  );

  // The filter goes off again, so the sheet shows every row as it did before.
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator('button[aria-label="Filter"]').click();
  return 'the auto-filter and the rules of the sheet travel in both files';
}

/** A text table with eight columns: a label, a number, a formula over that number and five texts. */
function scaleTable(rows) {
  const lines = [];
  for (let r = 0; r < rows; r++) {
    const cells = [`row-${r}`, String(r), `=B${r + 1}*2`];
    for (let c = 3; c < 8; c++) cells.push(`v${r}-${c}`);
    lines.push(cells.join(','));
  }
  return `${lines.join('\n')}\n`;
}

/** BV-06: an export offers its file quickly, blocks the main thread only briefly and leaves a page that answers. */
async function exportKeepsPageResponsive(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  await watchLongTasks(page);
  const timings = {};

  const exportAll = async (scenario) => {
    for (const { extension, button } of EXPORTS) {
      await watchLongTasks(page);
      const file = await downloadFromClick(page, () => page.locator(button).click());
      // The observer reports a task only once it has ended.
      await page.waitForTimeout(100);
      const blocked = longest(await longTasks(page));
      check(
        file.ms <= DOWNLOAD_BUDGET_MS,
        `${scenario}: ${extension} took ${file.ms}ms to offer its file (budget ${DOWNLOAD_BUDGET_MS}ms)`
      );
      check(
        blocked <= LONG_TASK_BUDGET_MS,
        `${scenario}: ${extension} blocked the page for ${blocked}ms (budget ${LONG_TASK_BUDGET_MS}ms)`
      );
      timings[`${scenario}.${extension}`] = {
        toDownloadMs: file.ms,
        longestTaskMs: blocked,
        bytes: file.bytes.length,
      };
    }
    // Afterwards the page answers a key press at once.
    await cell(page, 0, 0).click();
    const started = Date.now();
    await page.keyboard.press('ArrowDown');
    const cursor = await activeCell(page);
    const answeredIn = Date.now() - started;
    check(
      cursor?.row === 1,
      `${scenario}: after the exports a key press moves the cursor to ${JSON.stringify(cursor)}`
    );
    check(answeredIn <= RESPONSIVE_BUDGET_MS, `${scenario}: the page answered a key press only after ${answeredIn}ms`);
  };

  await exportAll('sample');

  const scale = path.join(ARTIFACTS_DIR, 'veto-scale.csv');
  fs.writeFileSync(scale, scaleTable(SCALE_ROWS));
  await watchLongTasks(page);
  const started = Date.now();
  await page.locator('input[type="file"]').setInputFiles(scale);
  await page.waitForFunction(
    (title) => document.querySelector('input[aria-label="Workbook title"]')?.value === title,
    'veto-scale',
    { timeout: 60_000 }
  );
  await page.waitForSelector('[role="gridcell"][title="row-0"]');
  timings.import = {
    cells: SCALE_ROWS * 8,
    ms: Date.now() - started,
    longestTaskMs: longest(await longTasks(page)),
  };
  await exportAll(`${SCALE_ROWS} rows`);

  // The import time is reported as a fact: the gate judges the exports, not how fast a file parses.
  const timed = (name) => `${name}: file after ${timings[name].toDownloadMs}ms, longest task ${timings[name].longestTaskMs}ms`;
  const names = ['sample', `${SCALE_ROWS} rows`].flatMap((scenario) =>
    EXPORTS.map((entry) => `${scenario}.${entry.extension}`)
  );
  return {
    timings,
    evidence:
      `importing ${timings.import.cells} cells took ${timings.import.ms}ms (longest task ${timings.import.longestTaskMs}ms, reported, not judged); ` +
      `${names.map(timed).join('; ')} (budgets: ${DOWNLOAD_BUDGET_MS}ms to the file, ${LONG_TASK_BUDGET_MS}ms per task); ` +
      'the page answers key presses afterwards',
  };
}

export const FILE_OBJECTIONS = [
  { id: 'BV-04', objection: 'The palette buries the export', run: paletteOffersExports },
  { id: 'BV-05', objection: 'The downloads are not usable workbooks', run: downloadsAreWorkbooks },
  { id: 'BV-06', objection: 'Exporting freezes the page', run: exportKeepsPageResponsive },
];

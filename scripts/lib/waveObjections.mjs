/**
 * scripts/lib/waveObjections.mjs — what the buyer fears of the wave: a pivot that builds a sheet
 * whose figures answer for the source, that is built again from that source, and that refuses a
 * form it cannot fill; the three charts that joined the builder keeping their shape; an archive
 * that lies about its size turned away before anything reads into it; and a formula that reaches
 * out of the workbook kept as text on the way in and on the way out. The objection is refuted
 * against the built app.
 */
import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';
import { ARTIFACTS_DIR, check } from './harness.mjs';
import { cell, figureOf, formulaBarValue, typeRows } from './grid.mjs';
import { selectCells } from './fill.mjs';
import { downloadFromClick } from './downloads.mjs';
import { importFile } from './fileProof.mjs';
import { LEDGER_TOTAL } from './sample.mjs';
import { addChart, select, BLOCKS, COLUMN, BY_CATEGORY } from './chartProof.mjs';
import { FORM, PICTURE, cardAt, marksOf, openCharts, undo } from './charts.mjs';
import { DATA, DATA_COL, addField, openForm } from './pivotProof.mjs';

const DIALOG = '[role="dialog"][aria-label="Pivot Table"]';
const NOTICE = '.og-notice-text';

/** Types the block beside the ledger and marks it, the way the form reads its source. */
async function typeAndMark(page) {
  await typeRows(page, DATA_COL, DATA);
  await selectCells(page, { row: 0, col: DATA_COL }, { row: 5, col: DATA_COL + 3 });
}

/** Builds the pivot of the block with Month in its rows and the sum of Amount in its values. */
async function buildMonthlyPivot(page) {
  await typeAndMark(page);
  await openForm(page);
  await addField(page, 'Rows', 'Month');
  await addField(page, 'Values', 'Amount');
  await page.getByRole('button', { name: 'Create pivot table' }).click();
  await page.waitForSelector('[role="tab"]:has-text("Pivot")');
}

/**
 * The pivot sheet names what it summed and holds the sum of the source, recomputed here
 * from the figures the proof typed into the block.
 */
async function pivotAnswersForItsFigures(page, _input, _browser, _baseUrl) {
  await page.waitForSelector(LEDGER_TOTAL);
  await buildMonthlyPivot(page);

  const header = ((await cell(page, 0, 1).textContent()) ?? '').trim();
  check(
    header === 'Sum of Amount',
    `The pivot sheet names its values column "${header}" instead of "Sum of Amount"`
  );
  const wanted = DATA.slice(1).reduce((sum, [, texts]) => sum + Number(texts[3]), 0);
  let held = 0;
  for (let row = 1; row < 10; row += 1) {
    const label = ((await cell(page, row, 0).textContent()) ?? '').trim();
    if (!label) break;
    held += figureOf((await cell(page, row, 1).textContent()) ?? '');
  }
  check(held === wanted, `The pivot sheet sums ${held} where the source holds ${wanted}`);
  return 'the pivot sheet names "Sum of Amount" and holds the sum of the source, recomputed in Node';
}

/** The row of the pivot sheet whose label is `label`, counted from the first row of data. */
async function rowOfLabel(page, label) {
  for (let row = 1; row < 10; row += 1) {
    if (((await cell(page, row, 0).textContent()) ?? '').trim() === label) return row;
  }
  return -1;
}

/**
 * A figure of the source changes under the pivot: the sheet keeps what it held until the
 * command builds it again, and each of the two moves is one step of the undo history —
 * one undo back to the stale figures, the next takes the ledger edit back, one more
 * takes the sheet away.
 */
async function pivotRebuilds(page, _input, _browser, _baseUrl) {
  await page.waitForSelector(LEDGER_TOTAL);
  await buildMonthlyPivot(page);

  // To the ledger: the amount of the first January row changes from 100 to 500, so a rebuilt
  // pivot would answer 700 for January.
  await page.locator('[role="tab"]', { hasText: 'Operating Ledger' }).click();
  await cell(page, 1, DATA_COL + 3).click();
  await page.keyboard.type('500');
  await page.keyboard.press('Enter');

  // Back on the pivot sheet the figure of January is stale: it holds what was typed, not
  // what stands now. The sheet orders the months the way the sort feature orders a column,
  // so January is found by its label, not by its place.
  await page.locator('[role="tab"]', { hasText: 'Pivot' }).click();
  const january = await rowOfLabel(page, 'Jan');
  check(january > 0, `The pivot sheet holds no row of January to read its stale figure from`);
  const stale = figureOf((await cell(page, january, 1).textContent()) ?? '');
  check(stale === 300, `The pivot sheet holds ${stale} before a refresh where its source said 300`);

  await page.locator('[data-ribbon-tab="insert"]').click();
  await page.locator('.og-ribbon-strip [data-pivot="refresh"]').click();
  await cell(page, january, 1).filter({ hasText: '700' }).waitFor({ state: 'visible', timeout: 5000 });

  // One undo puts the stale figures back. The edit of the ledger sits between the two moves
  // in the history, so the next undo takes that figure back to 100 while the sheet stays,
  // and one more takes the sheet away: the two moves cost one undo each.
  await undo(page);
  await cell(page, january, 1).filter({ hasText: '300' }).waitFor({ state: 'visible', timeout: 5000 });
  await undo(page);
  await page.locator('[role="tab"]', { hasText: 'Operating Ledger' }).click();
  const figure = ((await cell(page, 1, DATA_COL + 3).textContent()) ?? '').trim();
  check(
    figure === '100',
    `The undo after the refresh left the ledger figure "${figure}" where the typed 500 stood`
  );
  await undo(page);
  await page.locator('[role="tab"]:has-text("Pivot")').waitFor({ state: 'detached', timeout: 5000 });
  return 'a changed source leaves the sheet stale until a refresh, one undo back to the stale figures, one more takes the sheet away';
}

/**
 * Two fields in the columns are refused with a sentence: the button that builds stays at
 * rest, no sheet is made, and the refusal records no step of the undo history — the first
 * undo after it still undoes the typing.
 */
async function pivotRefusesTwoColumns(page, _input, _browser, _baseUrl) {
  await page.waitForSelector(LEDGER_TOTAL);
  await typeAndMark(page);
  await openForm(page);
  // A value field first: without one, the form refuses the missing value before the two columns.
  await addField(page, 'Values', 'Amount');
  await addField(page, 'Columns', 'Region');
  await addField(page, 'Columns', 'Month');

  const refusal = page.locator('.pivot-dialog__refusal');
  await refusal.waitFor({ state: 'visible' });
  check(
    (await refusal.textContent()) === 'Two column fields are not supported yet.',
    `Two column fields are refused with "${await refusal.textContent()}"`
  );
  const insert = page.getByRole('button', { name: 'Create pivot table' });
  check((await insert.getAttribute('disabled')) !== null, 'A refused pivot leaves the button that builds it enabled');

  await page.keyboard.press('Escape');
  await page.locator(DIALOG).waitFor({ state: 'detached' });
  check(
    (await page.locator('[role="tab"]:has-text("Pivot")').count()) === 0,
    'A refused pivot left a sheet behind'
  );
  // The first undo after the refusal undoes the typing — the last figure of the block
  // is gone, not a step a refusal would have recorded.
  await undo(page);
  const lastTyped = ((await cell(page, 5, DATA_COL + 3).textContent()) ?? '').trim();
  check(
    lastTyped === '',
    `The first undo after a refusal leaves the typed figure "${lastTyped}" where no pivot step was recorded`
  );
  return 'two column fields are refused with a sentence, nothing builds, and the refusal records no undo step';
}

/**
 * The three charts that joined the builder keep their shape: an area fills its ground, a
 * stacked area fills it in layers, a doughnut bends its slice around an outer and an inner
 * radius; the form changes the look in place, and one undo takes the change back.
 */
async function threeChartsKeepTheirLook(page, _input, _browser, _baseUrl) {
  await page.waitForSelector(LEDGER_TOTAL);
  await typeRows(page, COLUMN, BLOCKS);
  await select(page, BY_CATEGORY);
  await openCharts(page);

  let place = 0;
  for (const kind of ['area', 'stackedArea', 'doughnut']) {
    const card = await addChart(page, kind, place);
    const marks = await marksOf(card);
    if (kind === 'doughnut') {
      check((marks.slice ?? 0) >= 1, 'The doughnut draws no slice at all');
      const d = await card.locator(PICTURE).locator('[data-mark="slice"]').first().getAttribute('d');
      // The path spells an arc the way the chart does, `A` before its radius with no room
      // between them (the pie's way), so the radius follows the letter at once.
      const radii = [...(d ?? '').matchAll(/A\s*([\d.]+)/g)].map((m) => Number(m[1]));
      check(
        radii.length >= 2,
        `A doughnut slice bends around ${radii.length} arc radii where a ring holds two`
      );
      check(
        Math.min(...radii) < Math.max(...radii),
        'A doughnut slice bends around one radius, where a ring holds an outer and an inner one'
      );
    } else {
      const wanted = kind === 'stackedArea' ? 2 : 1;
      check(
        (marks.area ?? 0) >= wanted,
        `The ${kind} draws ${marks.area ?? 0} of its area paths where it draws at least ${wanted}`
      );
    }
    place += 1;
  }

  // The form changes the look of the first of them in place, and one undo takes it back.
  const card = cardAt(page, 0);
  const titled = () => card.locator(PICTURE).getAttribute('aria-label');
  const was = await titled();
  await card.getByRole('button', { name: 'Format this chart' }).click();
  const title = card.locator(FORM).locator('input').first();
  await title.fill('Revenues by region');
  await title.press('Enter');
  check((await titled()) === 'Revenues by region', `A new title leaves the chart titled "${await titled()}"`);
  await undo(page);
  check((await titled()) === was, `One undo after a new title leaves the chart titled "${await titled()}" instead of "${was}"`);
  return 'an area fills, a stacked area layers, a doughnut holds its ring, and the form changes the look with one undo';
}

/** An archive whose parts claim to open far wider than the grid may open. */
function lyingArchive() {
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Product', 'Amount'],
    ['Apple', 100],
    ['Pear', 120],
  ]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Data');
  // The parts are deflated: a stored part whose sizes disagree is damaged on its face, and the
  // archive must be refused on its sizes, not on that mismatch.
  const bytes = XLSX.write(book, { type: 'buffer', bookType: 'xlsx', compression: true });
  // The size a part claims stands in the central directory and again in its local header;
  // both are told to lie, so the counting refuses the archive before anything reads into it.
  for (let at = 0; at + 46 <= bytes.length; at += 1) {
    if (bytes.readUInt32LE(at) === 0x02014b50) bytes.writeUInt32LE(0x7fffffff, at + 24);
    if (bytes.readUInt32LE(at) === 0x04034b50) bytes.writeUInt32LE(0x7fffffff, at + 22);
  }
  return bytes;
}

/**
 * The lying archive is turned away in a blink: the notice names the limit of a part and says
 * the open workbook was left alone, no sheet joins the workbook, and the tabs stand as they were.
 */
async function bombIsRefused(page, _input, _browser, _baseUrl) {
  await page.waitForSelector(LEDGER_TOTAL);
  const tabsBefore = await page.locator('[role="tab"]').count();
  const bombPath = path.join(ARTIFACTS_DIR, 'lying-import.xlsx');
  fs.writeFileSync(bombPath, lyingArchive());

  const at = Date.now();
  await page.locator('input[type="file"]').setInputFiles(bombPath);
  const alert = page.locator('[role="alert"]');
  await alert.waitFor({ state: 'visible' });
  const took = Date.now() - at;
  const refusal = (await alert.textContent()) ?? '';
  check(
    /open wider than the \d+ MiB/.test(refusal),
    `The refused archive says "${refusal}" instead of naming the limit`
  );
  check(refusal.includes('not changed'), 'The refusal does not say the open workbook was left alone');
  check(took < 2000, `The refused archive took ${took}ms to be turned away`);
  check(
    (await page.locator('[role="tab"]').count()) === tabsBefore,
    'The refused archive left a sheet behind'
  );
  await page.getByRole('button', { name: /Dismiss message/i }).click();
  return `the lying archive is turned away in ${took}ms, the notice names the limit and the workbook stands as it was`;
}

/** A file made elsewhere: a table whose first cell runs a command behind a pipe. */
function guardedFile() {
  const sheet = XLSX.utils.aoa_to_sheet([
    ['plain', 7],
    ['more', 8],
  ]);
  sheet.A1.f = "cmd|' /c calc'!A0";
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Notes');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
}

/**
 * The formula that reaches out of the workbook is kept as text on the way in — the cell shows
 * the sentence of the formula and the notice says so — and on the way out: the exported file
 * holds the text and no formula at all.
 */
async function formulaIsKept(page, _input, _browser, _baseUrl) {
  await page.waitForSelector(LEDGER_TOTAL);
  const guardedPath = path.join(ARTIFACTS_DIR, 'guarded-import.xlsx');
  fs.writeFileSync(guardedPath, guardedFile());
  // The fixture carries the formula: what the writer stripped would prove nothing.
  const written = XLSX.read(fs.readFileSync(guardedPath), { type: 'buffer' });
  check(
    Boolean(written.Sheets[written.SheetNames[0]].A1?.f),
    'The guarded fixture was written without its formula'
  );

  await importFile(page, guardedPath);
  const notice = page.locator(NOTICE);
  await notice.waitFor({ state: 'visible' });
  const said = (await notice.textContent()) ?? '';
  check(said.includes('kept as text'), `The guarded import says "${said}" instead of what it kept as text`);

  // The cell the formula sat in holds the sentence of the formula, not what it would run.
  await cell(page, 0, 0).click();
  const held = await formulaBarValue(page);
  check(held.includes('cmd|'), `The guarded cell holds "${held}" instead of the formula kept as text`);
  await page.locator('.og-notice-dismiss').click();

  // The export carries the text and no formula: what is read back holds no formula field.
  const download = downloadFromClick(page, () =>
    page.locator('button[title="Export workbook as XLSX"]').click()
  );
  const { bytes } = await download;
  const book = XLSX.read(bytes, { type: 'buffer' });
  const kept = book.Sheets[book.SheetNames[0]].A1;
  check(!kept?.f, `The exported cell still carries a formula: ${kept?.f}`);
  check(
    String(kept?.v ?? '').includes('cmd|'),
    `The exported cell holds "${kept?.v}" instead of the text`
  );
  return 'the reaching formula is kept as text on the way in and carries no formula on the way out';
}

export const WAVE_OBJECTIONS = [
  {
    id: 'BV-34',
    objection: 'The pivot sheet does not name what it summed, or its figures do not answer for the source',
    run: pivotAnswersForItsFigures,
  },
  {
    id: 'BV-35',
    objection: 'A changed source is not rebuilt by the command, or the two moves cost more than one undo each',
    run: pivotRebuilds,
  },
  {
    id: 'BV-36',
    objection: 'Two column fields build a sheet, or a refusal is recorded as a step of the undo history',
    run: pivotRefusesTwoColumns,
  },
  {
    id: 'BV-37',
    objection: 'An area, a stacked area or a doughnut loses its shape, or the form cannot change and undo their look',
    run: threeChartsKeepTheirLook,
  },
  {
    id: 'BV-38',
    objection: 'An archive that lies about its size opens anyway, is slow to refuse, or leaves the workbook changed',
    run: bombIsRefused,
  },
  {
    id: 'BV-39',
    objection: 'A formula that reaches out of the workbook runs from an imported file, or leaves as a formula in an export',
    run: formulaIsKept,
  },
];

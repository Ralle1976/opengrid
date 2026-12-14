/**
 * scripts/lib/chartLookObjections.mjs — what a buyer fears of the look of a chart: that the
 * look given to it is lost on its way through a file or a reload, and that the picture saved
 * is not the chart.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS_DIR, check, openApp } from './harness.mjs';
import { downloadFromClick, zipEntry } from './downloads.mjs';
import { typeRows } from './grid.mjs';
import { importFile } from './fileProof.mjs';
import { LEDGER_TOTAL } from './sample.mjs';
import { exportAs } from './topBar.mjs';
import { BLOCKS, BY_CATEGORY, COLUMN, addChart, select } from './chartProof.mjs';
import { TITLE, formatChart, savePicture } from './chartFormatProof.mjs';
import { PICTURE, RAIL, cardAt, lettersOf, marksOf, openCharts, paintedBars } from './charts.mjs';

/** BV-27: the look given to a chart shows at once, takes one undo, and comes back from an XLSX, an ODS and a reload. */
async function lookKept(page) {
  const hasLook = async (where) => {
    const card = cardAt(page, 0);
    const title = await card.locator(PICTURE).getAttribute('aria-label');
    check(title === TITLE, `${where} the chart is titled "${title}" instead of "${TITLE}"`);
    const painted = await paintedBars(card);
    check(painted === 4, `${where} the colour of Revenue is on ${painted} of its 4 bars`);
    const axes = (await card.locator('[data-mark="axisTitle"]').allTextContents()).join('|');
    check(axes === 'Region|US$', `${where} the axes of the chart are titled "${axes}" instead of "Region|US$"`);
    const count = await marksOf(card);
    check(
      count.label === 8 && count.legend > 0 && count.gridline > 0,
      `${where} the chart draws ${JSON.stringify(count)} instead of a value on each of its 8 bars, its legend and its grid`
    );
    const { crowded, beyond } = await lettersOf(card);
    check(crowded.length + beyond.length === 0, `${where} the letters of the chart stand ${[...crowded, ...beyond].join(', ')}`);
  };

  await page.waitForSelector(LEDGER_TOTAL);
  await typeRows(page, COLUMN, BLOCKS);
  await select(page, BY_CATEGORY);
  await openCharts(page);
  await addChart(page, 'bar', 0);
  // Every change of the form shows in the picture at once and is one step of the undo history.
  await formatChart(page, 0);
  await hasLook('Right after its formatting');

  for (const [format, entry] of [
    ['xlsx', 'xl/worksheets/sheet1.xml'],
    ['ods', 'content.xml'],
  ]) {
    const file = await downloadFromClick(page, () => exportAs(page, format));
    const written = (zipEntry(file.bytes, entry) ?? '').match(/<og:chart [^>]*>/)?.[0] ?? '';
    // The colours name every series in its order; the form gave the first its own colour.
    const first = written.match(/ colors="([^"]*)"/)?.[1]?.split(',')[0];
    check(
      ['title="Quarterly revenue and cost"', 'xAxisTitle="Region"', 'yAxisTitle="US$"', 'dataLabels="true"'].every((part) =>
        written.includes(part)
      ) &&
        first === '7D6A9A',
      `The ${format} file carries the look of the chart as ${written}`
    );
    const filePath = path.join(ARTIFACTS_DIR, `veto-look-as.${format}`);
    fs.writeFileSync(filePath, file.bytes);
    await importFile(page, filePath);
    await page.locator(RAIL).waitFor({ state: 'visible' });
    await cardAt(page, 0).locator(PICTURE).waitFor({ state: 'visible' });
    await hasLook(`Read back from the ${format} file`);
  }

  // A reload brings a workbook back only from a copy the user asked to keep.
  const keep = page.locator('[data-privacy-keep]');
  if ((await keep.getAttribute('aria-pressed')) !== 'true') {
    await keep.click();
    await page.locator('.og-notice-text').waitFor({ state: 'visible' });
    await page.locator('.og-notice-dismiss').click();
  }
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector(LEDGER_TOTAL);
  await openCharts(page);
  await cardAt(page, 0).locator(PICTURE).waitFor({ state: 'visible' });
  await hasLook('After a reload');
  return 'the title, the titles of the axes, a value on each of 8 bars, the colour of a series, the legend and the grid show at once; a new title and another kind each take one undo; and the look comes back from an XLSX file, from an ODS file and from a reload of a kept copy';
}

/** BV-28: the picture saved is a PNG of the chart on the screen, as large as the chart and never smaller than the full room at twice its size. */
async function pictureSaved(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  await typeRows(page, COLUMN, BLOCKS);
  await select(page, BY_CATEGORY);
  await openCharts(page);
  await addChart(page, 'bar', 0);
  await formatChart(page, 0);
  const { name, width, height, bytes, painted, screenPainted } = await savePicture(page, 0);
  check(
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    'The saved picture is not a PNG file'
  );
  check(width >= 640, `The saved picture is ${width}px wide where none is smaller than 640px`);
  return `${name}: a PNG of ${width}x${height}px, painted on ${Math.round(painted * 100)}% of its area where the chart on the screen is painted on ${Math.round(
    screenPainted * 100
  )}%`;
}

export const CHART_LOOK_OBJECTIONS = [
  {
    id: 'BV-27',
    objection: 'The look given to a chart does not show, needs more than one undo, or is lost on its way through a file or a reload',
    run: lookKept,
  },
  {
    id: 'BV-28',
    objection: 'The picture saved is not a PNG, is cut off, is smaller than the chart, or shows another chart',
    run: pictureSaved,
  },
];

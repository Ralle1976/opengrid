/**
 * scripts/lib/chartFormatProof.mjs — the look of a chart in the visual proof: the form that
 * changes it in place, the picture it saves, and the charts of a workbook that comes back from
 * its XLSX and its ODS file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS_DIR, check } from './harness.mjs';
import { downloadFromClick, zipEntry } from './downloads.mjs';
import { exportAs } from './topBar.mjs';
import { importFile } from './fileProof.mjs';
import { inkOf, pngSize } from './picture.mjs';
import { ALL_KINDS, FORM, KIND_LINE, PICTURE, RAIL, cardAt, kindsInRail, lettersOf, marksOf, paintedBars, undo } from './charts.mjs';

export const TITLE = 'Quarterly revenue and cost';

/**
 * Changes the look of the chart at `place` in place: its title, the titles of its axes, what
 * it writes on its marks, the colour of the series Revenue, its legend and its grid, and its
 * kind. Every change shows in the picture at once and is one step of the undo history. A
 * title the field may not lose stays where the field is emptied or left with Escape.
 */
export async function formatChart(page, place) {
  const card = cardAt(page, place);
  const named = () => card.locator(KIND_LINE).textContent();
  const titled = () => card.locator(PICTURE).getAttribute('aria-label');
  const [was, range] = [await named(), await titled()];
  await card.getByRole('button', { name: 'Format this chart' }).click();
  const form = card.locator(FORM);
  const title = form.locator('input').first();

  await title.fill('Revenue by region');
  await title.press('Enter');
  check((await titled()) === 'Revenue by region', `A title given in the form leaves the chart titled "${await titled()}"`);
  await undo(page);
  check((await titled()) === range, `One undo after a new title leaves the chart titled "${await titled()}" instead of "${range}"`);

  await title.fill(TITLE);
  await title.press('Enter');
  const axes = form.locator('.og-chart-axes input');
  await axes.nth(0).fill('Region');
  await axes.nth(0).press('Enter');
  await axes.nth(1).fill('US$');
  await axes.nth(1).press('Enter');
  const axisTitles = (await card.locator('[data-mark="axisTitle"]').allTextContents()).join('|');
  check(axisTitles === 'Region|US$', `The axes of the chart are titled "${axisTitles}" instead of "Region|US$"`);
  await form.getByLabel('Data labels').check();
  check((await card.locator('[data-mark="label"]').count()) > 0, 'A chart with its data labels switched on writes nothing on its marks');
  await form.getByRole('radiogroup', { name: 'Revenue', exact: true }).getByRole('radio', { name: '#7D6A9A' }).click();
  check((await paintedBars(card)) === 4, `The series Revenue wears its chosen colour on ${await paintedBars(card)} of its 4 bars`);
  for (const [label, mark] of [
    ['Legend', 'legend'],
    ['Gridlines', 'gridline'],
  ]) {
    await form.getByLabel(label).uncheck();
    check((await card.locator(`[data-mark="${mark}"]`).count()) === 0, `A chart with its ${label} switched off still draws it`);
    await form.getByLabel(label).check();
    check((await card.locator(`[data-mark="${mark}"]`).count()) > 0, `A chart with its ${label} switched on again draws none`);
  }
  await form.locator('select').selectOption('line');
  check((await named()) === 'Line chart', `The kind chosen in the form leaves the chart a "${await named()}"`);
  const asLine = await marksOf(card);
  check(asLine.bar === undefined && asLine.line === 2, `The chart turned into a line chart draws ${JSON.stringify(asLine)}`);
  await undo(page);
  check((await named()) === was, `One undo after a change of the kind leaves the chart a "${await named()}" instead of a "${was}"`);
  await title.fill('');
  await title.press('Enter');
  await title.fill('Scratch');
  await title.press('Escape');
  check((await titled()) === TITLE, `An emptied title field and one left with Escape leave the chart titled "${await titled()}"`);
  return { card, form };
}

/**
 * Saves the chart at `place` as a picture and checks what came down: a PNG laid out as the
 * chart on the screen is and never smaller than the full room of a chart at twice its size,
 * painted as the chart is and in more colours than ink alone.
 */
export async function savePicture(page, place) {
  const card = cardAt(page, place);
  // The picture is laid out for the width of its card, where the card is narrower than the room of a chart.
  const [units, tall, wide] = await card
    .locator(PICTURE)
    .evaluate((svg) => [svg.viewBox.baseVal.width, svg.viewBox.baseVal.height, svg.getBoundingClientRect().width]);
  const laid = Math.min(320, Math.max(200, Math.round(wide)));
  check(Math.abs(units - laid) <= 1, `The picture is laid out for ${units} units where its card is ${wide}px wide instead of ${laid}`);
  const { name, bytes } = await downloadFromClick(page, () =>
    card.getByRole('button', { name: 'Save as PNG' }).click()
  );
  check(name === `${TITLE}.png`, `The saved picture is called "${name}" instead of "${TITLE}.png"`);
  const { width, height } = pngSize(bytes);
  const scale = Math.max(2, Math.ceil(640 / units));
  check(
    width === units * scale && height === tall * scale,
    `The saved picture is ${width}x${height}px instead of ${units * scale}x${tall * scale}px, the chart at ${scale} pixels for every unit`
  );
  const saved = await inkOf(page, bytes);
  const shown = await inkOf(page, await card.locator(PICTURE).screenshot());
  check(saved.tones >= 4, `The saved picture is painted in ${saved.tones} tones; the chart on the screen shows ${shown.tones}`);
  const share = (part) => `${Math.round(part * 100)}%`;
  // Twice the size paints its edges a little otherwise; a series that went missing moves far more than a tenth.
  check(
    Math.abs(saved.painted - shown.painted) <= shown.painted * 0.1,
    `The saved picture is painted on ${share(saved.painted)} of its area, the chart on the screen on ${share(shown.painted)}`
  );
  return { name, width, height, painted: saved.painted, tones: saved.tones, screenPainted: shown.painted, screenTones: shown.tones, bytes };
}

/**
 * The charts travel in the workbook: an XLSX and an ODS file each carry all eight, and the
 * workbook read back from each shows them again as they were, the formatted one with its look.
 */
export async function roundTrip(page, shoot) {
  check((await kindsInRail(page)) === ALL_KINDS, `Before the file is written the rail shows "${await kindsInRail(page)}"`);
  for (const [format, entry, name] of [
    ['xlsx', 'xl/worksheets/sheet1.xml', 'charts-as-xlsx'],
    ['ods', 'content.xml', 'charts-as-ods'],
  ]) {
    const file = await downloadFromClick(page, () => exportAs(page, format));
    const xml = zipEntry(file.bytes, entry) ?? '';
    const written = (xml.match(/<og:chart /g) ?? []).length;
    check(written === 11, `The ${format} file carries ${written} charts in ${entry} instead of 11`);
    check(xml.includes(`title="${TITLE}"`), `The ${format} file does not carry the title the chart was given`);
    const filePath = path.join(ARTIFACTS_DIR, `${name}.${format}`);
    fs.writeFileSync(filePath, file.bytes);
    await importFile(page, filePath);
    await page.locator(RAIL).waitFor({ state: 'visible' });
    await cardAt(page, 10).locator(PICTURE).waitFor({ state: 'visible' });
    check((await kindsInRail(page)) === ALL_KINDS, `Read back from the ${format} file the rail shows "${await kindsInRail(page)}"`);
    const formatted = cardAt(page, 3);
    const title = await formatted.locator(PICTURE).getAttribute('aria-label');
    check(title === TITLE, `Read back from the ${format} file the chart is titled "${title}" instead of "${TITLE}"`);
    check((await paintedBars(formatted)) === 4, `Read back from the ${format} file the colour of Revenue is on ${await paintedBars(formatted)} of its 4 bars`);
    const { crowded, beyond } = await lettersOf(formatted);
    check(crowded.length + beyond.length === 0, `Read back from the ${format} file the letters of the chart stand ${[...crowded, ...beyond].join(', ')}`);
  }
  await cardAt(page, 3).scrollIntoViewIfNeeded();
  await shoot(page, 'chart-roundtrip', RAIL);
}

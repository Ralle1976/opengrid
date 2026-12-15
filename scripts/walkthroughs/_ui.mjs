/**
 * scripts/walkthroughs/_ui.mjs — the app the way the scenarios reach it, with the interface in
 * German. The names of buttons come from the catalogue of the app, so a scenario names no
 * German word twice. Reading and editing the grid is the work of scripts/lib/grid.mjs; this adds
 * what a recording needs: every move of the mouse is also a move of the drawn pointer, and both
 * arrive together.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadHelp } from '../lib/helpModel.mjs';
import { cell, waitForCellFigure, waitForCellText } from '../lib/grid.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const catalogue = loadHelp(root).catalogues;

/** A text of the German interface, as the app shows it. */
export const t = (key, vars) => {
  let text = catalogue.de[key] ?? catalogue.en[key] ?? key;
  for (const [name, value] of Object.entries(vars ?? {})) text = text.replaceAll(`{${name}}`, String(value));
  return text;
};

export { cell };
export const DIALOG = '[role="dialog"]';

export async function typeIn(page, row, col, text, { delay = 55 } = {}) {
  await cell(page, row, col).click();
  await page.keyboard.type(text, { delay });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
}

/** Types a block of rows into the sheet, each row from the first column on. */
export async function typeBlock(page, rows, { delay = 55 } = {}) {
  for (const [row, texts] of rows) {
    for (const [col, text] of texts.entries()) await typeIn(page, row, col, text, { delay });
  }
}

/** Goes to a cell with the pointer and types into it, as the picture of a recording shows it. */
export async function enter(page, rec, row, col, text, { delay = 65 } = {}) {
  await rec.pressAt(await rec.centreOf(cell(page, row, col)), { after: 150 });
  await page.keyboard.type(text, { delay });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
}

/** Adds a sheet and gives the new tab a name. */
export async function addSheet(page, rec, name) {
  await rec.click(page.getByRole('button', { name: t('tabs.add'), exact: true }));
  const tab = page.getByRole('tab').nth(1);
  await rec.hover(tab);
  await tab.dblclick();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(name, { delay: 70 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
}

export { waitForCellFigure, waitForCellText };

/**
 * Chooses the option of a select whose text holds a word. The name of a column in the sort
 * dialog carries the heading of the list ("C – Umsatz"), so the word of the data is what a
 * scenario names and not the whole label.
 */
export async function selectByText(select, word) {
  const index = await select
    .locator('option')
    .evaluateAll((options, needle) => options.findIndex((option) => (option.textContent ?? '').includes(needle)), word);
  if (index < 0) throw new Error(`No option of the list holds "${word}"`);
  await select.selectOption({ index });
}

/** Waits until a cell's text matches, whatever invisible signs a format puts into it. */
export async function waitForCellMatch(page, row, col, pattern) {
  for (const until = Date.now() + 5000; ; await page.waitForTimeout(50)) {
    const title = (await cell(page, row, col).getAttribute('title')) ?? '';
    if (pattern.test(title)) return;
    if (Date.now() > until) throw new Error(`Cell ${row + 1}/${col + 1} shows "${title}" instead of /${pattern.source}/`);
  }
}

/**
 * Holds the mouse down at one point and lets go at another, in one movement: the mouse goes in
 * steps and the drawn pointer glides on the same curve, so the band of a selection or a fill
 * follows the pointer the picture shows.
 */
export async function dragMouse(rec, page, from, to, { glide = 700, steps = 28 } = {}) {
  await rec.move(from, 450);
  await page.mouse.move(from.x, from.y);
  await rec.wait(150);
  await page.mouse.down();
  const easing = (k) => 1 - Math.pow(1 - k, 3);
  const gliding = rec.move(to, glide);
  for (let step = 1; step <= steps; step++) {
    await rec.wait(glide / steps);
    const k = easing(step / steps);
    await page.mouse.move(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k);
  }
  await gliding;
  await rec.wait(200);
  await page.mouse.up();
  await rec.wait(350);
}

/** Marks a range in one drag, from one cell to another. */
export async function dragRange(rec, page, from, to, { glide = 700 } = {}) {
  await dragMouse(rec, page, await rec.centreOf(cell(page, from.row, from.col)), await rec.centreOf(cell(page, to.row, to.col)), { glide });
}

/** Pulls the fill handle of the selected cells down to a cell. */
export async function dragFill(rec, page, to, { glide = 700 } = {}) {
  await dragMouse(rec, page, await rec.centreOf(page.locator('.og-fill-handle').first()), await rec.centreOf(cell(page, to.row, to.col)), { glide });
}

/** Presses a ribbon tab by its name in the app and lets the strip redraw. */
export async function ribbonTab(rec, page, tab) {
  await rec.click(page.locator(`[data-ribbon-tab="${tab}"]`));
}

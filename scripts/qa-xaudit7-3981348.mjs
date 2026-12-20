#!/usr/bin/env node
/**
 * scripts/qa-xaudit7-3981348.mjs — the merged block at the edge of the window, measured
 * the way a reader sees it: the same column of two rows has to stand at the same place.
 */
import fs from 'node:fs';
import path from 'node:path';
import { launchChromium, openApp, startServer } from './lib/harness.mjs';

const ROOT = process.cwd();
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts');
const PORT = 4201;

const cell = (page, row, col) =>
  page.locator(`[role="grid"] tbody tr[aria-rowindex="${row + 1}"] [role="gridcell"]`).nth(col);

async function pasteText(page, text) {
  await page.evaluate((text) => {
    const grid = document.querySelector('.og-grid-viewport');
    const dt = new DataTransfer();
    dt.setData('text/plain', text);
    grid.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, text);
  await page.waitForTimeout(350);
}

const server = await startServer('dev', PORT);
const browser = await launchChromium();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
const page = await context.newPage();
await openApp(page, server.baseUrl);
await pasteText(page, Array.from({ length: 120 }, (_, i) => `Row${i + 1}`).join('\n'));
await cell(page, 9, 0).click();
await cell(page, 11, 1).click({ modifiers: ['Shift'] });
await page.locator('button[aria-label="Merge cells"]').first().click();
await page.waitForTimeout(400);

const height = await page.evaluate(() => {
  const row = document.querySelector('[role="grid"] tbody tr[data-row]');
  return row ? Math.round(row.getBoundingClientRect().height) : 26;
});
await page.locator('.og-grid-viewport').evaluate((el, top) => {
  el.scrollTop = top;
}, 10 * height + 1);
await page.waitForTimeout(600);

const geo = await page.evaluate(() => {
  const rowOf = (n) => {
    const tr = document.querySelector(`[role="grid"] tbody tr[data-row="${n}"]`);
    if (!tr) return null;
    return [...tr.querySelectorAll('td[data-col]')].map((td) => ({
      col: td.getAttribute('data-col'),
      x: Math.round(td.getBoundingClientRect().x),
      text: (td.textContent ?? '').trim().slice(0, 8),
    }));
  };
  return {
    anchorRendered: !!document.querySelector('td[data-row="9"][data-col="0"]'),
    row10: rowOf(10),
    row11: rowOf(11),
    row13: rowOf(13),
  };
});

const at = (row, col) => row?.find((c) => c.col === String(col));
const sameColumn = (row, col) => {
  const a = at(row, col);
  const b = at(geo.row13, col);
  return a && b ? { a: a.x, b: b.x, same: a.x === b.x, aText: a.text, bText: b.text } : null;
};

console.log(JSON.stringify(geo, null, 2));
for (const col of [0, 1, 2, 3]) {
  const m = sameColumn(geo.row10, col);
  console.log(
    `column ${col}: row10 x=${m?.a} (${m?.aText}) vs row13 x=${m?.b} (${m?.bText}) -> ${m?.same ? 'aligned' : 'SHIFTED'}`
  );
}
const shifted = [0, 1, 2, 3].some((col) => sameColumn(geo.row10, col)?.same === false);
console.log(shifted ? 'RESULT: the columns of the row inside the block are shifted' : 'RESULT: aligned');
await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-U7-merged-edge.png') });
await browser.close();
server.stop();

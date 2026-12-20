#!/usr/bin/env node
/** Replay the failing proof sequence: comment -> popover -> drawer -> close, then Ctrl+Shift+K. */
import { collectPageErrors, launchChromium, openApp, startServer } from './lib/harness.mjs';

const server = await startServer('dev', 4186);
const browser = await launchChromium();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = collectPageErrors(page);
await openApp(page, server.baseUrl);

const cell = (row, col) =>
  page.locator(`[role="grid"] tbody tr[aria-rowindex="${row + 1}"] [role="gridcell"]`).nth(col);
const snap = async (tag) => {
  const s = await page.evaluate(() => ({
    dialogs: [...document.querySelectorAll('[role="dialog"]')].map(
      (d) => d.getAttribute('aria-label') || String(d.className).slice(0, 50)
    ),
    active: document.activeElement
      ? `${document.activeElement.tagName}:${String(document.activeElement.className).slice(0, 50)}`
      : 'none',
  }));
  console.log(tag, JSON.stringify(s));
};

// comments stage exactly like the proof
await cell(1, 1).click();
await page.keyboard.press('Shift+F2');
await page.locator('textarea[placeholder="Write a note for this cell…"]').fill('Check Q4 variance');
await page.locator('[role="dialog"]').getByRole('button', { name: 'Save' }).click();
await page.locator('.og-cell-comment-mark').waitFor({ state: 'visible' });
await page.locator('.og-cell-comment-mark').click();
await page.getByText('Check Q4 variance').waitFor({ state: 'visible' });
await snap('popover open:');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await snap('after popover escape:');

// drawer stage exactly like the proof (Close with fallback Escape)
await page.locator('[data-ribbon-tab="insert"]').click();
await page.locator('button[aria-label="All comments"]').click();
await page.locator('[role="dialog"]').waitFor({ state: 'visible' });
await snap('drawer open:');
const closeHow = await page
  .locator('[role="dialog"]')
  .getByText('Close', { exact: true })
  .click()
  .then(() => 'clicked text Close')
  .catch(() => {
    return page.keyboard
      .press('Escape')
      .then(() => 'pressed Escape fallback');
  });
console.log('drawer close attempt:', closeHow);
await page.waitForTimeout(400);
const detached = await page
  .locator('[role="dialog"]')
  .waitFor({ state: 'detached', timeout: 3000 })
  .then(() => 'detached')
  .catch(() => 'STILL OPEN');
console.log('drawer state after close:', detached);
await snap('after drawer close:');

// now the hyperlink chord like the proof
await page.locator('button[aria-label="Add sheet"]').click();
await page.locator('.og-sheet-tab').first().click();
await cell(0, 0).click();
await cell(0, 0).dblclick();
await page.locator('.og-cell-editor').fill('Go to Sheet2');
await page.locator('.og-cell-editor').press('Enter');
await cell(0, 0).click();
await snap('before Ctrl+Shift+K:');
await page.keyboard.press('Control+Shift+KeyK');
await page.waitForTimeout(800);
await snap('after Ctrl+Shift+K:');

console.log('page errors:', errors.join(' | ') || 'none');
await browser.close();
server.stop();

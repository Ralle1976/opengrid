#!/usr/bin/env node
/** Minimal repro: does Ctrl+Shift+K still open the hyperlink dialog on a fresh sheet? */
import { collectPageErrors, launchChromium, openApp, startServer } from './lib/harness.mjs';

const server = await startServer('dev', 4185);
const browser = await launchChromium();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = collectPageErrors(page);
await openApp(page, server.baseUrl);

const cell = (row, col) =>
  page.locator(`[role="grid"] tbody tr[aria-rowindex="${row + 1}"] [role="gridcell"]`).nth(col);
const snap = async (tag) => {
  const s = await page.evaluate(() => ({
    dialogs: document.querySelectorAll('[role="dialog"]').length,
    active: document.activeElement
      ? `${document.activeElement.tagName}:${String(document.activeElement.className).slice(0, 60)}`
      : 'none',
    overlayCount: document.querySelectorAll('.og-suite-overlay, [data-suite-overlay]').length,
  }));
  console.log(tag, JSON.stringify(s));
};

await snap('fresh:');
await cell(0, 0).click();
await snap('after A1 click:');
await page.keyboard.press('Control+Shift+KeyK');
await page.waitForTimeout(800);
await snap('after Ctrl+Shift+K (fresh sheet):');

// retry with focus forced on the viewport
await page.locator('.og-grid-viewport').focus().catch(() => {});
await page.keyboard.press('Control+Shift+KeyK');
await page.waitForTimeout(800);
await snap('after retry with viewport focus:');

// escape whatever opened, then try add-sheet flow like the failing proof
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.locator('button[aria-label="Add sheet"]').click();
await page.waitForTimeout(400);
await snap('after Add sheet:');
await page.locator('.og-sheet-tab').first().click();
await cell(0, 0).click();
await cell(0, 0).dblclick();
await page.locator('.og-cell-editor').fill('Go to Sheet2');
await page.locator('.og-cell-editor').press('Enter');
await cell(0, 0).click();
await snap('before Ctrl+Shift+K (2-sheet flow):');
await page.keyboard.press('Control+Shift+KeyK');
await page.waitForTimeout(800);
await snap('after Ctrl+Shift+K (2-sheet flow):');

console.log('page errors:', errors.join(' | ') || 'none');
await browser.close();
server.stop();

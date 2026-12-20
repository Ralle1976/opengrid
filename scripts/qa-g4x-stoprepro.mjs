#!/usr/bin/env node
/** Verify: stop-rule on A1 rejects 'Go to Sheet2', editor stays open, chord swallowed by editor. */
import { collectPageErrors, launchChromium, openApp, startServer } from './lib/harness.mjs';

const server = await startServer('dev', 4187);
const browser = await launchChromium();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = collectPageErrors(page);
await openApp(page, server.baseUrl);

const cell = (row, col) =>
  page.locator(`[role="grid"] tbody tr[aria-rowindex="${row + 1}"] [role="gridcell"]`).nth(col);
const snap = async (tag) => {
  const s = await page.evaluate(() => ({
    dialogs: [...document.querySelectorAll('[role="dialog"]')].map(
      (d) => d.getAttribute('aria-label') || String(d.className).slice(0, 40)
    ),
    editorOpen: document.querySelectorAll('.og-cell-editor').length,
    alerts: document.querySelectorAll('[role="alert"]').length,
    active: document.activeElement
      ? `${document.activeElement.tagName}:${String(document.activeElement.className).slice(0, 40)}`
      : 'none',
  }));
  console.log(tag, JSON.stringify(s));
};

// validation stage condensed: stop list rule on A1
await cell(0, 0).click();
await page.locator('[data-ribbon-tab="data"]').click();
await page.locator('button[aria-label="Validation"]').click();
const dlg = page.locator('[role="dialog"]');
await dlg.waitFor({ state: 'visible' });
await dlg.getByRole('button', { name: 'Add' }).click();
await dlg.getByPlaceholder(/A,B,C/).fill('Alpha,Beta,Gamma');
await dlg.getByRole('button', { name: 'Save' }).click();
await dlg.getByText('Close', { exact: true }).click();
await dlg.waitFor({ state: 'detached' });

// invalid input -> editor stays open with alert
await cell(0, 0).dblclick();
await page.locator('.og-cell-editor').fill('InvalidOption');
await page.locator('.og-cell-editor').press('Enter');
await page.locator('[role="alert"]').waitFor({ state: 'visible' });
await snap('invalid rejected (editor + alert):');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await snap('after escape:');

// hyperlink stage exactly like the proof
await page.locator('button[aria-label="Add sheet"]').click();
await page.locator('.og-sheet-tab').first().click();
await cell(0, 0).click();
await cell(0, 0).dblclick();
await page.locator('.og-cell-editor').fill('Go to Sheet2');
await page.locator('.og-cell-editor').press('Enter');
await page.waitForTimeout(400);
await snap('after typing Go to Sheet2 into validated A1:');
await cell(0, 0).click();
await page.keyboard.press('Control+Shift+KeyK');
await page.waitForTimeout(800);
await snap('after Ctrl+Shift+K with rejected editor:');

console.log('page errors:', errors.join(' | ') || 'none');
await browser.close();
server.stop();

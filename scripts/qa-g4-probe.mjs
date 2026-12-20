#!/usr/bin/env node
import { collectPageErrors, launchChromium, openApp, startServer } from './lib/harness.mjs';

const server = await startServer('dev', 4183);
const browser = await launchChromium();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = collectPageErrors(page);
await openApp(page, server.baseUrl);

const cell = (row, col) =>
  page.locator(`[role="grid"] tbody tr[aria-rowindex="${row + 1}"] [role="gridcell"]`).nth(col);
const state = async (tag) => {
  const s = await page.evaluate(() => ({
    dialogs: document.querySelectorAll('[role="dialog"]').length,
    active: document.activeElement
      ? `${document.activeElement.tagName}.${String(document.activeElement.className).slice(0, 40)}`
      : 'none',
  }));
  console.log(tag, JSON.stringify(s));
};

// comment flow
await cell(1, 1).click();
await page.keyboard.press('Shift+F2');
await page.locator('textarea[placeholder="Write a note for this cell…"]').fill('Check Q4 variance');
await page.locator('[role="dialog"]').getByRole('button', { name: 'Save' }).click();
await page.locator('.og-cell-comment-mark').waitFor({ state: 'visible' });
await state('after comment save:');
await page.locator('.og-cell-comment-mark').click();
await page.getByText('Check Q4 variance').waitFor({ state: 'visible' });
await state('after popover open:');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await state('after popover escape:');

// drawer flow
await page.locator('[data-ribbon-tab="insert"]').click();
await page.locator('button[aria-label="All comments"]').click();
await page.waitForTimeout(600);
await state('after All comments:');
// close like a user: the X icon button
const closed = await page
  .locator('[role="dialog"] button[aria-label="Close"]')
  .click()
  .then(() => 'clicked X')
  .catch(() => 'no X found');
console.log('drawer close attempt:', closed);
await page.waitForTimeout(400);
await state('after drawer close:');

// hyperlink flow
await page.locator('button[aria-label="Add sheet"]').click();
await page.locator('.og-sheet-tab').first().click();
await cell(0, 0).click();
await cell(0, 0).dblclick();
await page.locator('.og-cell-editor').fill('Go to Sheet2');
await page.locator('.og-cell-editor').press('Enter');
await cell(0, 0).click();
await state('before Ctrl+Shift+K:');
await page.keyboard.press('Control+Shift+KeyK');
await page.waitForTimeout(1000);
await state('after Ctrl+Shift+K:');
console.log('page errors:', errors.join(' | ') || 'none');
await browser.close();
server.stop();

#!/usr/bin/env node
/** Instrumented virtualization probe: paste 600 rows, programmatic scroll, dump window state. */
import { collectPageErrors, launchChromium, openApp, startServer } from './lib/harness.mjs';

const server = await startServer('dev', 4191);
const browser = await launchChromium();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = collectPageErrors(page);
await openApp(page, server.baseUrl);

const dump = async (tag) => {
  const s = await page.evaluate(() => {
    const vp = document.querySelector('.og-grid-viewport');
    const rows = [
      ...document.querySelectorAll('[role="grid"] tbody tr[data-row]'),
    ].map((tr) => Number(tr.getAttribute('data-row')));
    return {
      scrollTop: vp.scrollTop,
      scrollHeight: vp.scrollHeight,
      clientHeight: vp.clientHeight,
      rendered: rows.length,
      min: rows.length ? Math.min(...rows) : null,
      max: rows.length ? Math.max(...rows) : null,
      has581: rows.includes(580),
      spacers: document.querySelectorAll('tr.og-row-spacer').length,
    };
  });
  console.log(tag, JSON.stringify(s));
};

await page.evaluate(() => {
  const grid = document.querySelector('.og-grid-viewport');
  const dt = new DataTransfer();
  dt.setData('text/plain', Array.from({ length: 600 }, (_, i) => `Row${i + 1}`).join('\n'));
  grid.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
});
await page.waitForTimeout(500);
await dump('after paste:');

await page.locator('.og-grid-viewport').evaluate((el) => {
  el.scrollTop = el.scrollHeight;
});
await page.waitForTimeout(500);
await dump('after scrollTop=scrollHeight:');

// try the click the baseline does
const tryClick = await page
  .locator('[role="grid"] tbody tr[aria-rowindex="581"] [role="gridcell"]')
  .first()
  .click()
  .then(() => 'clicked row 580')
  .catch((e) => `row-580 click failed: ${e.message.split('\n')[0]}`);
console.log(tryClick);
await dump('after click attempt:');

// alternative: scroll then wait longer, dump again
await page.locator('.og-grid-viewport').evaluate((el) => {
  el.scrollTop = el.scrollHeight;
});
await page.waitForTimeout(1200);
await dump('after second scroll + 1200ms:');

console.log('page errors:', errors.join(' | ') || 'none');
await browser.close();
server.stop();

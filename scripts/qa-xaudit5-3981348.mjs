#!/usr/bin/env node
/**
 * scripts/qa-xaudit5-3981348.mjs — the rest of the G4 findings, checked in the browser.
 *
 *   U5  the German UI: a refusal that the engine writes in English
 *   U6  virtualization: hiding the rows of the window one after the other
 *   U7  virtualization: a merged block at the edge of the window
 */
import fs from 'node:fs';
import path from 'node:path';
import { collectPageErrors, launchChromium, openApp, startServer } from './lib/harness.mjs';

const ROOT = process.cwd();
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts');
const PORT = 4199;
const DIALOG = '[role="dialog"]';

const results = [];
let scenario = 'start';

function report(name, ok, detail = '') {
  results.push({ scenario, name, ok, detail });
  console.log(`[${ok ? 'CONFIRMED' : 'DROPPED '}] ${scenario} :: ${name}${detail ? ` — ${detail}` : ''}`);
}

const cell = (page, row, col) =>
  page.locator(`[role="grid"] tbody tr[aria-rowindex="${row + 1}"] [role="gridcell"]`).nth(col);

async function typeIntoCell(page, row, col, value) {
  await cell(page, row, col).dblclick();
  const editor = page.locator('.og-cell-editor');
  await editor.fill(value);
  await editor.press('Enter');
}

async function pasteText(page, text, row = 0, col = 0) {
  await page.evaluate(
    ({ text, row, col }) => {
      const grid = document.querySelector('.og-grid-viewport');
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      const target = document.querySelector(
        `[role="grid"] tbody tr[aria-rowindex="${row + 1}"] [role="gridcell"]:nth-child(${col + 2})`
      );
      (target ?? grid).dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
      );
    },
    { text, row, col }
  );
  await page.waitForTimeout(350);
}

async function newPage(browser, viewport) {
  const context = await browser.newContext({ viewport, locale: 'de-DE' });
  return context.newPage();
}

async function main() {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const server = await startServer('dev', PORT);
  const browser = await launchChromium();
  const allErrors = [];

  try {
    // ------------------------------------------------------------------ U5
    scenario = 'U5 the German UI and the refusals of the engine';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      const languageButton = page.locator('button[aria-label*="Sprache"], button[aria-label*="Language"]').first();
      await languageButton.click();
      await page.waitForTimeout(400);
      await page.locator('[data-locale="de"]').first().click();
      await page.waitForTimeout(600);
      const germanUi = await page.locator('[data-ribbon-tab="data"]').count();
      report('U5 the interface switched to German', germanUi > 0, `data tab=${germanUi}`);

      // Merge B1:C1 over the ribbon.
      await cell(page, 0, 1).click();
      await cell(page, 0, 2).click({ modifiers: ['Shift'] });
      await page.locator('[data-ribbon-tab="home"]').click();
      await page.locator('button[aria-label="Zellen verbinden"]').click();
      await page.waitForTimeout(400);
      const merged = await page.evaluate(() => {
        const td = document.querySelector('td[data-row="0"][data-col="1"]');
        return td?.getAttribute('colspan') ?? null;
      });
      report('U5 the cells are merged', merged === '2', `colspan=${merged}`);

      // A1 holds text with a comma, so the text-to-columns tool reaches into the merge.
      await typeIntoCell(page, 0, 0, 'a,b');
      await cell(page, 0, 0).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Text in Spalten"]').click();
      const dlg = page.locator(DIALOG);
      await dlg.waitFor({ state: 'visible' });
      const next = dlg.getByRole('button', { name: /Weiter|Next/i }).first();
      if ((await next.count()) > 0) {
        await next.click().catch(() => {});
        await page.waitForTimeout(400);
      }
      const finish = dlg.getByRole('button', { name: /Fertigstellen|Finish/i }).first();
      if ((await finish.count()) > 0) {
        await finish.click().catch(() => {});
        await page.waitForTimeout(700);
      }
      const notice = await page.locator('[role="alert"]').first().innerText().catch(() => '');
      report(
        'U5 the refusal is in the language of the interface',
        notice.trim().length > 0 && !/[a-z]/.test(notice.trim()),
        `notice="${notice.trim()}" (english=${/would write into|merged cell|Unmerge|value, not a formula/i.test(notice)})`
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-U5-german.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ U6
    scenario = 'U6 virtualization: hiding the rows of the window';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await pasteText(page, Array.from({ length: 120 }, (_, i) => `Row${i + 1}`).join('\n'));
      await page.locator('.og-grid-viewport').evaluate((el) => {
        el.scrollTop = 0;
      });
      await page.waitForTimeout(300);
      let hidden = 0;
      for (let i = 0; i < 45; i += 1) {
        const head = page.locator('[role="grid"] tbody tr[data-row] th').first();
        if ((await head.count()) === 0) break;
        await head.click().catch(() => {});
        await head.click({ button: 'right' }).catch(() => {});
        const item = page
          .locator('.og-context-menu, [role="menu"]')
          .first()
          .getByText(/Hide Rows|Zeilen ausblenden/i)
          .first();
        if ((await item.count()) === 0) break;
        await item.click().catch(() => {});
        await page.waitForTimeout(110);
        hidden += 1;
      }
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(400);
      const after = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('[role="grid"] tbody tr[data-row]')].map((tr) =>
          Number(tr.getAttribute('data-row'))
        );
        const vp = document.querySelector('.og-grid-viewport');
        return {
          rendered: rows.length,
          min: rows.length ? Math.min(...rows) : null,
          max: rows.length ? Math.max(...rows) : null,
          scrollTop: Math.round(vp.scrollTop),
          scrollHeight: Math.round(vp.scrollHeight),
          bodyText: (document.querySelector('[role="grid"] tbody')?.innerText ?? '').trim(),
        };
      });
      report('U6 the rows were hidden one after the other', hidden >= 30, `hidden=${hidden}`);
      report(
        'U6 the grid still shows the rows that are left',
        after.rendered > 0,
        JSON.stringify({ ...after, bodyText: after.bodyText.slice(0, 40) })
      );
      report(
        'U6 the scrollbar still measures the whole sheet',
        after.scrollHeight >= 120 * 20,
        `scrollHeight=${after.scrollHeight}`
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-U6-hidden-rows.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ U7
    scenario = 'U7 virtualization: a merged block at the window edge';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await pasteText(page, Array.from({ length: 120 }, (_, i) => `Row${i + 1}`).join('\n'));
      await cell(page, 9, 0).click();
      await cell(page, 11, 1).click({ modifiers: ['Shift'] });
      await page.locator('button[aria-label="Merge cells"]').click();
      await page.waitForTimeout(400);
      const merged = await page.evaluate(
        () => document.querySelector('td[data-row="9"][data-col="0"]')?.getAttribute('rowspan') ?? null
      );
      report('U7 the block is merged', merged === '3', `rowspan=${merged}`);

      const height = await page.evaluate(() => {
        const row = document.querySelector('[role="grid"] tbody tr[data-row]');
        return row ? Math.round(row.getBoundingClientRect().height) : 26;
      });
      await page.locator('.og-grid-viewport').evaluate((el, top) => {
        el.scrollTop = top;
      }, 10 * height + 1);
      await page.waitForTimeout(600);
      const geo = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('[role="grid"] tbody tr[data-row]')].map((tr) => ({
          row: Number(tr.getAttribute('data-row')),
          cells: [...tr.querySelectorAll('td[data-col]')].map((td) => ({
            col: td.getAttribute('data-col'),
            x: Math.round(td.getBoundingClientRect().x),
          })),
        }));
        const anchor = document.querySelector('td[data-row="9"][data-col="0"]');
        return {
          anchorRendered: !!anchor,
          window: rows.map((r) => r.row),
          rows: rows.filter((r) => r.row >= 9 && r.row <= 14),
        };
      });
      report(
        'U7 the anchor of the block is outside the window',
        geo.anchorRendered === false,
        JSON.stringify({ anchorRendered: geo.anchorRendered, window: [geo.window[0], geo.window[geo.window.length - 1]] })
      );
      const row10 = geo.rows.find((r) => r.row === 10);
      const row13 = geo.rows.find((r) => r.row === 13);
      report(
        'U7 the columns of the rows inside the block still line up',
        !row10 || !row13 ? false : row10.cells[0]?.x === row13.cells[0]?.x,
        JSON.stringify({ row10: row10?.cells.slice(0, 3), row13: row13?.cells.slice(0, 3) })
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-U7-merged-edge.png') });
      allErrors.push(...errors);
      await page.context().close();
    }
  } catch (error) {
    report('probe crashed', false, String(error).slice(0, 400));
  } finally {
    await browser.close();
    server.stop();
  }

  const failed = results.filter((r) => !r.ok);
  console.log('\n=== SUMMARY ===');
  console.log(`checks: ${results.length}, dropped/failed: ${failed.length}`);
  for (const f of failed) console.log(`FAILED ${f.scenario} :: ${f.name} — ${f.detail}`);
  console.log('page errors:', allErrors.join(' | ') || 'none');
  fs.writeFileSync(
    path.join(ARTIFACTS_DIR, 'qa-xaudit5-3981348.json'),
    JSON.stringify({ results, pageErrors: allErrors }, null, 2)
  );
}

main().catch((error) => {
  console.error('probe crashed:', error);
  process.exitCode = 2;
});

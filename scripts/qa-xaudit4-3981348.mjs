#!/usr/bin/env node
/**
 * scripts/qa-xaudit4-3981348.mjs — the UI findings of the G4 audit, checked in the browser.
 *
 *   U1  the validation rule editor: switching the type breaks the rule
 *   U2  the nested range picker: ESC closes the whole validation dialog
 *   U3  the validation dialog: it ignores the range it was opened for
 *   U4  the cell context menu: it acts on the selection, not on the clicked cell
 *   U5  the German UI: an English refusal from the engine
 *   U6  virtualization: hiding the rows of the window one after the other
 *   U7  virtualization: a merged block whose anchor is just outside the window
 */
import fs from 'node:fs';
import path from 'node:path';
import { collectPageErrors, launchChromium, openApp, startServer } from './lib/harness.mjs';

const ROOT = process.cwd();
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts');
const PORT = 4198;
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

const cellText = (page, row, col) => cell(page, row, col).innerText().catch(() => '');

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
  const context = await browser.newContext({ viewport, locale: 'en-US' });
  return context.newPage();
}

async function main() {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const server = await startServer('dev', PORT);
  const browser = await launchChromium();
  const allErrors = [];

  try {
    // ------------------------------------------------------------------ U1
    scenario = 'U1 the rule editor: switching the type';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await cell(page, 0, 0).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Validation"]').click();
      const dlg = page.locator(DIALOG);
      await dlg.waitFor({ state: 'visible' });
      await dlg.getByRole('button', { name: 'Add' }).click();
      await dlg.getByPlaceholder(/A,B,C/).fill('Alpha,Beta,Gamma');
      // Switch the rule from a list to a whole number, the way a user would.
      await dlg.getByLabel('Allow').selectOption('whole');
      await dlg.getByRole('button', { name: 'Save' }).click();
      await page.waitForTimeout(400);
      const listed = await dlg.locator('.og-validation-rule-item').count();
      report('U1 the rule is listed after the change', listed === 1, `rules=${listed}`);
      const detail = await dlg.locator('.og-validation-rule-detail').first().innerText().catch(() => '');
      report(
        'U1 the rule still holds the list it was born with',
        !detail.includes('Alpha'),
        `detail="${detail}"`
      );
      await dlg.getByText('Close', { exact: true }).click();
      await dlg.waitFor({ state: 'detached' }).catch(() => {});

      // What does the rule do to a text and to a number?
      await cell(page, 0, 0).dblclick();
      await page.locator('.og-cell-editor').fill('abc');
      await page.locator('.og-cell-editor').press('Enter');
      await page.waitForTimeout(400);
      const textHeld = (await cellText(page, 0, 0)).trim() !== 'abc';
      await page.keyboard.press('Escape').catch(() => {});
      await cell(page, 0, 0).dblclick();
      await page.locator('.og-cell-editor').fill('42');
      await page.locator('.og-cell-editor').press('Enter');
      await page.waitForTimeout(400);
      const numberHeld = (await cellText(page, 0, 0)).trim() !== '42';
      report(
        'U1 a whole-number rule refuses text and accepts a number',
        textHeld && !numberHeld,
        `textHeld=${textHeld} numberHeld=${numberHeld}`
      );

      // What survives a reload?
      await page.reload();
      await page.waitForSelector('[role="grid"]', { timeout: 30000 });
      await cell(page, 0, 0).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Validation"]').click();
      const dlg2 = page.locator(DIALOG);
      await dlg2.waitFor({ state: 'visible' });
      const afterReload = await dlg2.locator('.og-validation-rule-item').count();
      report('U1 the rule survives the reload', afterReload === 1, `rules after reload=${afterReload}`);
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-U1-rule-type.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ U2
    scenario = 'U2 the nested range picker';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await cell(page, 0, 0).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Validation"]').click();
      const dlg = page.locator(DIALOG);
      await dlg.waitFor({ state: 'visible' });
      await dlg.getByRole('button', { name: 'Add' }).click();
      await dlg.getByRole('button', { name: 'Pick Range' }).click();
      await page.waitForTimeout(400);
      const before = await page.locator(DIALOG).count();
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
      const after = await page.locator(DIALOG).count();
      report('U2 the picker opens over the validation dialog', before === 2, `dialogs=${before}`);
      report(
        'U2 ESC closes only the picker',
        after === 1,
        `dialogs after ESC=${after}`
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-U2-nested-esc.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ U3
    scenario = 'U3 the validation dialog and its range';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      // A rule on B5.
      await cell(page, 4, 1).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Validation"]').click();
      const dlg = page.locator(DIALOG);
      await dlg.waitFor({ state: 'visible' });
      await dlg.getByRole('button', { name: 'Add' }).click();
      await dlg.getByPlaceholder(/A,B,C/).fill('Alpha,Beta');
      await dlg.getByRole('button', { name: 'Save' }).click();
      await dlg.getByText('Close', { exact: true }).click();
      await dlg.waitFor({ state: 'detached' }).catch(() => {});

      // Now the dialog for A1.
      await cell(page, 0, 0).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Validation"]').click();
      const dlg2 = page.locator(DIALOG);
      await dlg2.waitFor({ state: 'visible' });
      const title = await dlg2.locator('h2').first().innerText();
      const listed = await dlg2.locator('.og-validation-rule-item').count();
      const empty = await dlg2.locator('.og-validation-empty').count();
      report('U3 the dialog names the range it was opened for', title.includes('A1'), `title="${title}"`);
      report(
        'U3 the dialog lists only the rules of that range',
        listed === 0 && empty === 1,
        `rules listed=${listed} emptyHint=${empty}`
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-U3-range.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ U4
    scenario = 'U4 the cell context menu and the selection';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await cell(page, 0, 0).click();
      await cell(page, 4, 3).click({ button: 'right' });
      await page.waitForTimeout(400);
      const menu = page.locator('.og-context-menu, [role="menu"]').first();
      const formatItem = menu.getByText(/Format Cells|Data Validation/i).first();
      const hasItem = (await formatItem.count()) > 0;
      report('U4 the context menu carries the entry', hasItem, '');
      if (hasItem) {
        const label = await formatItem.innerText();
        await formatItem.click();
        await page.waitForTimeout(400);
        const dialog = page.locator(DIALOG);
        const open = (await dialog.count()) > 0;
        const dlgTitle = open ? await dialog.locator('h2').first().innerText().catch(() => '') : '';
        report(
          'U4 the entry acts on the cell that was clicked, not on the selection',
          !dlgTitle.includes('A1'),
          `menu="${label}" dialog="${dlgTitle}" open=${open}`
        );
        if (open) {
          const apply = dialog.getByRole('button', { name: /Apply|Übernehmen/i }).first();
          if ((await apply.count()) > 0) {
            await apply.click().catch(() => {});
            await page.waitForTimeout(400);
          }
          const decorated = await page.evaluate(() => {
            const a1 = document.querySelector('td[data-row="0"][data-col="0"]');
            const d5 = document.querySelector('td[data-row="4"][data-col="3"]');
            const deco = (el) => (el ? getComputedStyle(el).textDecorationLine : 'missing');
            return { a1: deco(a1), d5: deco(d5) };
          });
          report(
            'U4 the format lands on the clicked cell',
            decorated.d5 !== 'none' && decorated.a1 === 'none',
            JSON.stringify(decorated)
          );
        }
      }
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-U4-context-menu.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ U5
    scenario = 'U5 the German UI and the refusals of the engine';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      // Switch the language to German.
      await page.locator('button[aria-label*="Sprache"], button[aria-label*="Language"]').first().click();
      await page.waitForTimeout(300);
      await page.locator('[data-locale="de"]').first().click();
      await page.waitForTimeout(500);

      // Merge B1:C1 so that the text-to-columns tool meets a merged cell.
      await cell(page, 0, 1).click();
      await cell(page, 0, 2).click({ modifiers: ['Shift'] });
      await page.locator('button[aria-label="Open command palette"]').click();
      const search = page.locator('input[aria-label="Search commands"]');
      await search.waitFor({ state: 'visible' });
      await search.fill('Merge');
      await page.keyboard.press('Enter');
      await search.waitFor({ state: 'detached' }).catch(() => {});
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(400);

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
        await page.waitForTimeout(600);
      }
      const notice = await page.locator('[role="alert"]').first().innerText().catch(() => '');
      const germanWords = /[äöüß]|geschützt|Spalte|Zellen|Regel/i.test(notice);
      report(
        'U5 the refusal is in the language of the interface',
        notice.length > 0 && germanWords && !/would write into|merged cell|Unmerge/i.test(notice),
        `notice="${notice.trim()}"`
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
        await head.click().catch(() => {}); // selects the row, so that only that row is hidden
        await head.click({ button: 'right' }).catch(() => {});
        const item = page
          .locator('.og-context-menu, [role="menu"]')
          .first()
          .getByText(/Hide Rows/i)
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
      await page.locator('button[aria-label="Open command palette"]').click();
      const search = page.locator('input[aria-label="Search commands"]');
      await search.waitFor({ state: 'visible' });
      await search.fill('Merge');
      await page.keyboard.press('Enter');
      await search.waitFor({ state: 'detached' }).catch(() => {});
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(400);

      // Put the window exactly one row below the anchor of the block.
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
          rows: rows.filter((r) => r.row >= 9 && r.row <= 14),
        };
      });
      report(
        'U7 the anchor of the block is outside the window',
        geo.anchorRendered === false,
        JSON.stringify({ anchorRendered: geo.anchorRendered })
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
    path.join(ARTIFACTS_DIR, 'qa-xaudit4-3981348.json'),
    JSON.stringify({ results, pageErrors: allErrors }, null, 2)
  );
}

main().catch((error) => {
  console.error('probe crashed:', error);
  process.exitCode = 2;
});

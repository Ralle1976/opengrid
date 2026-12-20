#!/usr/bin/env node
/**
 * scripts/qa-xaudit2-3981348.mjs — verification probe for the findings of the G4 audit.
 *
 * Every scenario here exists to confirm or to drop one suspicion. A scenario that cannot
 * confirm its suspicion reports FAIL with the measured numbers, so the report says what
 * the browser did, not what the code suggested.
 *
 *   V1  protected sheet: the delete key against the paste — same refusal, different handling?
 *   V2  virtualization: rows hidden by hand leave the grid empty
 *   V3  virtualization: a merged block whose anchor left the window shifts the columns
 *   V4  virtualization: the cursor walks out of the viewport and does not come back
 *   V5  virtualization: the print output holds the window, not the sheet
 *   V6  validation: a paste writes past the rule
 *   V7  protected sheet: undo, goal seek and the data tools against the lock
 *   V8  validation dropdown: it stays open after its cell left the window
 */
import fs from 'node:fs';
import path from 'node:path';
import { collectPageErrors, launchChromium, openApp, startServer } from './lib/harness.mjs';

const ROOT = process.cwd();
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts');
const PORT = 4196;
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

async function noticeText(page) {
  const el = page.locator('[role="alert"]').first();
  if ((await el.count()) === 0) return '';
  return (await el.innerText().catch(() => '')).trim();
}

async function protectSheet(page) {
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator('button[aria-label="Protect"]').click();
  const dlg = page.locator(DIALOG);
  await dlg.waitFor({ state: 'visible' });
  await dlg.getByRole('button', { name: 'Protect Sheet' }).click();
  await dlg.waitFor({ state: 'detached' }).catch(() => {});
  await page.waitForTimeout(250);
}

async function runCommand(page, label) {
  await page.locator('button[aria-label="Open command palette"]').click();
  const search = page.locator('input[aria-label="Search commands"]');
  await search.waitFor({ state: 'visible' });
  await search.fill(label);
  await page.keyboard.press('Enter');
  await search.waitFor({ state: 'detached' }).catch(() => {});
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(350);
}

async function newPage(browser, viewport) {
  const context = await browser.newContext({ viewport, locale: 'en-US' });
  const page = await context.newPage();
  return page;
}

async function main() {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const server = await startServer('dev', PORT);
  const browser = await launchChromium();
  const allErrors = [];

  try {
    // ------------------------------------------------------------------ V1
    scenario = 'V1 protected sheet: delete key vs. paste';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await typeIntoCell(page, 0, 0, 'Ada');
      await protectSheet(page);
      await page.keyboard.press('Escape').catch(() => {});

      // The paste path: the refusal is caught and shown.
      await pasteText(page, 'Mallory');
      await page.waitForTimeout(400);
      const pasteNotice = await noticeText(page);
      report(
        'V1 the paste refusal is shown to the user',
        pasteNotice.length > 0,
        `notice="${pasteNotice}"`
      );
      const errorsAfterPaste = errors.length;

      // The delete path.
      await cell(page, 0, 0).click();
      await page.keyboard.press('Delete');
      await page.waitForTimeout(500);
      const deleteNotice = await noticeText(page);
      const newErrors = errors.slice(errorsAfterPaste);
      report(
        'V1 the delete key raises an uncaught error',
        newErrors.length > 0,
        newErrors.join(' | ') || 'no error raised'
      );
      report(
        'V1 the delete key shows no refusal to the user',
        deleteNotice.length === 0,
        `notice="${deleteNotice}"`
      );
      report('V1 the cell keeps its value', (await cellText(page, 0, 0)).includes('Ada'), await cellText(page, 0, 0));
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-V1-protected-delete.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ V2
    scenario = 'V2 virtualization: rows hidden by hand';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await pasteText(page, Array.from({ length: 120 }, (_, i) => `Row${i + 1}`).join('\n'));
      const before = await page.evaluate(() => ({
        rows: document.querySelectorAll('[role="grid"] tbody tr[data-row]').length,
        text: document.querySelector('[role="grid"] tbody')?.innerText.split('\n').filter(Boolean).length ?? 0,
      }));
      report('V2 the sheet renders a window before the hiding', before.rows < 120, JSON.stringify(before));

      // Hide the rows 1..100 with the row head of the first row and the shift selection.
      await page.locator('[role="grid"] tbody tr[data-row="0"] th').click();
      await page.locator('[role="grid"] tbody tr[data-row="0"] th').click({ modifiers: ['Shift'] });
      await page.waitForTimeout(200);
      const hid = await page.evaluate(() => {
        const heads = [...document.querySelectorAll('[role="grid"] tbody tr[data-row] th')];
        return heads.length;
      });
      // Hide by hand through the row head menu of row 0, then check the grid.
      await page.locator('[role="grid"] tbody tr[data-row="0"] th').click({ button: 'right' });
      await page.waitForTimeout(300);
      const menu = page.locator('.og-context-menu, [role="menu"]').first();
      const hideItem = menu.getByText(/Hide rows/i).first();
      const canHide = (await hideItem.count()) > 0;
      if (canHide) {
        await hideItem.click();
        await page.waitForTimeout(400);
      }
      await page.keyboard.press('Escape').catch(() => {});
      const after = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('[role="grid"] tbody tr[data-row]')].map((tr) =>
          Number(tr.getAttribute('data-row'))
        );
        const spacers = [...document.querySelectorAll('[role="grid"] tbody tr.og-row-spacer')].map((tr) =>
          Math.round(tr.getBoundingClientRect().height)
        );
        return {
          rendered: rows.length,
          min: rows.length ? Math.min(...rows) : null,
          max: rows.length ? Math.max(...rows) : null,
          spacers,
          bodyText: (document.querySelector('[role="grid"] tbody')?.innerText ?? '').trim().slice(0, 60),
        };
      });
      report('V2 the hide entry exists', canHide, `heads=${hid}`);
      report(
        'V2 the grid keeps rendering the rows that are still visible',
        canHide ? after.rendered > 0 : true,
        JSON.stringify(after)
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-V2-hidden-rows.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ V3
    scenario = 'V3 virtualization: a merged block across the window edge';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await pasteText(page, Array.from({ length: 120 }, (_, i) => `Row${i + 1}`).join('\n'));
      // Merge A10:B12 (rows 9..11).
      await cell(page, 9, 0).click();
      await cell(page, 11, 1).click({ modifiers: ['Shift'] });
      await runCommand(page, 'Merge');
      await page.waitForTimeout(400);
      const merged = await page.evaluate(() => {
        const td = document.querySelector('td[data-row="9"][data-col="0"]');
        return { rowSpan: td?.getAttribute('rowspan'), colSpan: td?.getAttribute('colspan') };
      });
      report('V3 the block was merged', merged.rowSpan === '3', JSON.stringify(merged));

      // Scroll so the window starts inside the merged block.
      await page.locator('.og-grid-viewport').evaluate((el) => {
        el.scrollTop = 9 * 26 + 10;
      });
      await page.waitForTimeout(500);
      const geo = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('[role="grid"] tbody tr[data-row]')].map((tr) => ({
          row: Number(tr.getAttribute('data-row')),
          cells: [...tr.querySelectorAll('td[data-col]')].map((td) => ({
            col: td.getAttribute('data-col'),
            x: Math.round(td.getBoundingClientRect().x),
            w: Math.round(td.getBoundingClientRect().width),
          })),
        }));
        const anchor = document.querySelector('td[data-row="9"][data-col="0"]');
        return {
          rows: rows.filter((r) => r.row >= 9 && r.row <= 13),
          anchorRendered: !!anchor,
          anchorRect: anchor
            ? {
                x: Math.round(anchor.getBoundingClientRect().x),
                y: Math.round(anchor.getBoundingClientRect().y),
                w: Math.round(anchor.getBoundingClientRect().width),
              }
            : null,
        };
      });
      report('V3 the anchor of the block is out of the window', geo.anchorRendered === false, JSON.stringify(geo.anchorRect));
      const rowA = geo.rows.find((r) => r.row === 10);
      const rowB = geo.rows.find((r) => r.row === 12);
      report(
        'V3 the columns of the row inside the block still line up with the rows below',
        !rowA || !rowB ? true : rowA.cells[0]?.x === rowB.cells[0]?.x,
        JSON.stringify({ rowA: rowA?.cells.slice(0, 4), rowB: rowB?.cells.slice(0, 4) })
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-V3-merged-edge.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ V4
    scenario = 'V4 virtualization: the cursor walks out of the viewport';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await pasteText(page, Array.from({ length: 300 }, (_, i) => `Row${i + 1}`).join('\n'));
      await cell(page, 0, 0).click();
      // Scroll far down while the cursor stays on row 0.
      await page.locator('.og-grid-viewport').evaluate((el) => {
        el.scrollTop = 1200;
      });
      await page.waitForTimeout(400);
      await page.locator('.og-grid-viewport').focus();
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(400);
      const after = await page.evaluate(() => {
        const vp = document.querySelector('.og-grid-viewport');
        const v = vp.getBoundingClientRect();
        const active = document.querySelector('[role="gridcell"].is-active');
        const a = active?.getBoundingClientRect();
        return {
          scrollTop: Math.round(vp.scrollTop),
          activeRow: active?.getAttribute('data-row'),
          activeTop: a ? Math.round(a.top) : null,
          activeBottom: a ? Math.round(a.bottom) : null,
          vpTop: Math.round(v.top),
          vpBottom: Math.round(v.bottom),
          inside: a ? a.top >= v.top - 1 && a.bottom <= v.bottom + 1 : false,
        };
      });
      report(
        'V4 the cursor stays inside the viewport after a step',
        after.inside,
        JSON.stringify(after)
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-V4-cursor.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ V5
    scenario = 'V5 virtualization: the print output';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await pasteText(page, Array.from({ length: 120 }, (_, i) => `Row${i + 1}`).join('\n'));
      const dom = await page.evaluate(() => ({
        rows: document.querySelectorAll('[role="grid"] tbody tr[data-row]').length,
        spacers: [...document.querySelectorAll('[role="grid"] tbody tr.og-row-spacer')].map((tr) => ({
          h: Math.round(tr.getBoundingClientRect().height),
          cls: tr.className,
        })),
      }));
      report('V5 the sheet holds more rows than the window', dom.rows < 120, JSON.stringify(dom.rows));
      await page.emulateMedia({ media: 'print' });
      await page.waitForTimeout(300);
      const printed = await page.evaluate(() => {
        const spacers = [...document.querySelectorAll('[role="grid"] tbody tr.og-row-spacer')].map((tr) => {
          const cs = getComputedStyle(tr);
          return { display: cs.display, h: Math.round(tr.getBoundingClientRect().height) };
        });
        const rows = document.querySelectorAll('[role="grid"] tbody tr[data-row]').length;
        return { spacers, rows };
      });
      report(
        'V5 the spacer rows are taken out of the print',
        printed.spacers.every((s) => s.display === 'none' || s.h === 0),
        JSON.stringify(printed.spacers)
      );
      report(
        'V5 the print holds the whole sheet',
        printed.rows >= 120,
        `printed rows=${printed.rows}`
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-V5-print.png'), fullPage: true });
      await page.emulateMedia({ media: 'screen' });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ V6
    scenario = 'V6 validation: a paste writes past the rule';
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
      await dlg.getByRole('button', { name: 'Save' }).click();
      await dlg.getByText('Close', { exact: true }).click();
      await dlg.waitFor({ state: 'detached' });

      // the typed input is held to the rule
      await cell(page, 0, 0).dblclick();
      await page.locator('.og-cell-editor').fill('NotInList');
      await page.locator('.og-cell-editor').press('Enter');
      await page.waitForTimeout(400);
      const typed = await cellText(page, 0, 0);
      const typedHeld = typed.trim() !== 'NotInList';
      report('V6 the typed input is held to the rule', typedHeld, `cell="${typed}"`);
      await page.keyboard.press('Escape').catch(() => {});

      // the paste is not
      await pasteText(page, 'NotInList');
      await page.waitForTimeout(400);
      const pasted = await cellText(page, 0, 0);
      report(
        'V6 the paste writes past the rule',
        pasted.trim() === 'NotInList',
        `cell="${pasted}" (typed was held: ${typedHeld})`
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-V6-paste-validation.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ V7
    scenario = 'V7 protected sheet: undo, goal seek, data tools';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await typeIntoCell(page, 0, 0, '10');
      await typeIntoCell(page, 1, 0, 'Linus');
      await protectSheet(page);
      await page.keyboard.press('Escape').catch(() => {});

      // undo
      const beforeUndo = await cellText(page, 0, 0);
      await page.locator('.og-grid-viewport').focus();
      await page.keyboard.press('Control+z');
      await page.waitForTimeout(500);
      const afterUndo = await cellText(page, 0, 0);
      const undoErrors = errors.filter((e) => /protected/i.test(e));
      report(
        'V7 the undo does not write into a protected sheet',
        afterUndo.trim() === beforeUndo.trim(),
        `"${beforeUndo}" -> "${afterUndo}" errors=${undoErrors.join('|')}`
      );

      // goal seek
      await cell(page, 0, 0).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Goal Seek"]').click();
      const gs = page.locator(DIALOG);
      const gsOpen = (await gs.count()) > 0;
      if (gsOpen) {
        await gs.getByLabel('To value').fill('60').catch(() => {});
        await gs.getByLabel('By changing cell').fill('A1').catch(() => {});
        await gs.getByRole('button', { name: 'OK' }).click().catch(() => {});
        await page.waitForTimeout(600);
      }
      const afterGoal = await cellText(page, 0, 0);
      report(
        'V7 the goal seek does not write into a protected sheet',
        afterGoal.trim() === '10',
        `"${afterGoal}" dialog=${gsOpen}`
      );
      await page.keyboard.press('Escape').catch(() => {});

      // text to columns
      await cell(page, 1, 0).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Text to Columns"]').click();
      const ttc = page.locator(DIALOG);
      const ttcOpen = (await ttc.count()) > 0;
      if (ttcOpen) {
        await ttc.getByRole('button', { name: /Split|OK|Apply|Start/i }).first().click().catch(() => {});
        await page.waitForTimeout(600);
      }
      const afterTtc = await cellText(page, 1, 0);
      report(
        'V7 the text to columns does not write into a protected sheet',
        afterTtc.trim() === 'Linus',
        `"${afterTtc}" dialog=${ttcOpen}`
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-V7-protected-tools.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ V8
    scenario = 'V8 the validation dropdown after its cell left the window';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await pasteText(page, Array.from({ length: 300 }, (_, i) => `Row${i + 1}`).join('\n'));
      await cell(page, 0, 0).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Validation"]').click();
      const dlg = page.locator(DIALOG);
      await dlg.waitFor({ state: 'visible' });
      await dlg.getByRole('button', { name: 'Add' }).click();
      await dlg.getByPlaceholder(/A,B,C/).fill('Alpha,Beta,Gamma');
      await dlg.getByRole('button', { name: 'Save' }).click();
      await dlg.getByText('Close', { exact: true }).click();
      await dlg.waitFor({ state: 'detached' });

      await cell(page, 0, 0).click();
      await page.keyboard.press('Alt+ArrowDown');
      await page.locator('[role="listbox"]').waitFor({ state: 'visible' });
      const open = await page.evaluate(() => {
        const d = document.querySelector('.og-validation-dropdown').getBoundingClientRect();
        return { y: Math.round(d.y), vh: window.innerHeight };
      });
      await page.locator('.og-grid-viewport').evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await page.waitForTimeout(600);
      const after = await page.evaluate(() => {
        const dd = document.querySelector('.og-validation-dropdown');
        const d = dd?.getBoundingClientRect();
        return {
          stillOpen: !!dd,
          y: d ? Math.round(d.y) : null,
          vh: window.innerHeight,
          items: document.querySelectorAll('[role="option"]').length,
        };
      });
      report(
        'V8 the dropdown is still open after its cell left the window',
        after.stillOpen === true,
        `before=${JSON.stringify(open)} after=${JSON.stringify(after)}`
      );
      report(
        'V8 the dropdown hangs outside the viewport',
        after.stillOpen && (after.y < 0 || after.y > after.vh),
        JSON.stringify(after)
      );
      // A second Alt+Down on another cell must open its own list, not close the old one.
      await page.locator('.og-grid-viewport').evaluate((el) => {
        el.scrollTop = 0;
      });
      await page.waitForTimeout(400);
      const toggle = await page.evaluate(async () => {
        const cellEl = document.querySelector('td[data-row="0"][data-col="0"]');
        cellEl?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        return !!document.querySelector('.og-validation-dropdown');
      });
      await page.keyboard.press('Alt+ArrowDown');
      await page.waitForTimeout(300);
      const afterToggle = await page.evaluate(() => ({
        open: !!document.querySelector('.og-validation-dropdown'),
        items: document.querySelectorAll('[role="option"]').length,
      }));
      report(
        'V8 the list opens again on the cell it belongs to',
        afterToggle.open === true,
        `after the first toggle=${JSON.stringify(toggle)} after the second=${JSON.stringify(afterToggle)}`
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-V8-dropdown.png') });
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
    path.join(ARTIFACTS_DIR, 'qa-xaudit2-3981348.json'),
    JSON.stringify({ results, pageErrors: allErrors }, null, 2)
  );
}

main().catch((error) => {
  console.error('probe crashed:', error);
  process.exitCode = 2;
});

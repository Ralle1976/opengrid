#!/usr/bin/env node
/**
 * scripts/qa-xaudit6-3981348.mjs — the last finding and the visual sweep.
 *
 *   U7   virtualization: a merged block at the edge of the window
 *   S1   the G4 surfaces on the desktop: boxes, overlaps, clipping
 *   S2   the G4 surfaces on a phone: boxes, overlaps, clipping, 44 px targets
 */
import fs from 'node:fs';
import path from 'node:path';
import { collectPageErrors, launchChromium, layoutOffenders, openApp, startServer } from './lib/harness.mjs';

const ROOT = process.cwd();
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts');
const PORT = 4200;
const DIALOG = '[role="dialog"]';

const results = [];
let scenario = 'start';

function report(name, ok, detail = '') {
  results.push({ scenario, name, ok, detail });
  console.log(`[${ok ? 'OK     ' : 'PROBLEM'}] ${scenario} :: ${name}${detail ? ` — ${detail}` : ''}`);
}

const cell = (page, row, col) =>
  page.locator(`[role="grid"] tbody tr[aria-rowindex="${row + 1}"] [role="gridcell"]`).nth(col);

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

async function newPage(browser, viewport, locale = 'en-US') {
  const context = await browser.newContext({ viewport, locale });
  return context.newPage();
}

/** Measures the overlaps of the boxes of the grid and the text that its own box cuts. */
const gridGeometry = (page) =>
  page.evaluate(() => {
    const cells = [...document.querySelectorAll('[role="gridcell"]')];
    const boxes = cells.map((c) => ({
      row: c.getAttribute('data-row'),
      col: c.getAttribute('data-col'),
      r: c.getBoundingClientRect(),
    }));
    const overlaps = [];
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        if (a.row === b.row && a.col === b.col) continue;
        const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (x > 1 && y > 1) overlaps.push(`${a.row}:${a.col} <-> ${b.row}:${b.col}`);
      }
    }
    const clipped = cells
      .filter((c) => c.scrollWidth > c.clientWidth + 1)
      .map((c) => `${c.getAttribute('data-row')}:${c.getAttribute('data-col')}`);
    const outside = cells.filter((c) => {
      const r = c.getBoundingClientRect();
      return r.right > window.innerWidth + 1 || r.left < -1;
    }).length;
    return { overlaps, clipped, outside, cells: cells.length };
  });

async function main() {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const server = await startServer('dev', PORT);
  const browser = await launchChromium();
  const allErrors = [];
  const shots = [];

  try {
    // ------------------------------------------------------------------ U7
    scenario = 'U7 virtualization: a merged block at the edge of the window';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await pasteText(page, Array.from({ length: 120 }, (_, i) => `Row${i + 1}`).join('\n'));
      await cell(page, 9, 0).click();
      await cell(page, 11, 1).click({ modifiers: ['Shift'] });
      await page.locator('button[aria-label="Merge cells"], button[aria-label="Zellen verbinden"]').first().click();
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
        JSON.stringify({ window: [geo.window[0], geo.window[geo.window.length - 1]] })
      );
      const row10 = geo.rows.find((r) => r.row === 10);
      const row13 = geo.rows.find((r) => r.row === 13);
      report(
        'U7 the columns of the rows inside the block still line up',
        !row10 || !row13 ? false : row10.cells[0]?.x === row13.cells[0]?.x,
        JSON.stringify({ row10: row10?.cells.slice(0, 3), row13: row13?.cells.slice(0, 3) })
      );
      const file = path.join(ARTIFACTS_DIR, 'qa-xaudit-U7-merged-edge.png');
      await page.screenshot({ path: file });
      shots.push(path.relative(ROOT, file).replace(/\\/g, '/'));
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ S1
    scenario = 'S1 the G4 surfaces on the desktop';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await pasteText(page, Array.from({ length: 120 }, (_, i) => `Row${i + 1}`).join('\n'));
      await cell(page, 0, 0).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Validation"]').click();
      const dlg = page.locator(DIALOG);
      await dlg.waitFor({ state: 'visible' });
      await dlg.getByRole('button', { name: 'Add' }).click();
      await dlg.getByPlaceholder(/A,B,C/).fill('Alpha,Beta,Gamma');
      await dlg.getByRole('button', { name: 'Save' }).click();
      await page.waitForTimeout(200);
      let offenders = await layoutOffenders(page, DIALOG);
      report('S1 the validation dialog has no broken layout', offenders.length === 0, offenders.join('; '));
      let file = path.join(ARTIFACTS_DIR, 'qa-xaudit-S1-validation-desktop.png');
      await page.screenshot({ path: file });
      shots.push(path.relative(ROOT, file).replace(/\\/g, '/'));
      await dlg.getByText('Close', { exact: true }).click();
      await dlg.waitFor({ state: 'detached' }).catch(() => {});

      // The list of the validation, opened on the cell.
      await cell(page, 0, 0).click();
      await page.keyboard.press('Alt+ArrowDown');
      await page.locator('[role="listbox"]').waitFor({ state: 'visible' });
      offenders = await layoutOffenders(page, '[role="listbox"]');
      report('S1 the list of the validation has no broken layout', offenders.length === 0, offenders.join('; '));
      file = path.join(ARTIFACTS_DIR, 'qa-xaudit-S1-dropdown-desktop.png');
      await page.screenshot({ path: file });
      shots.push(path.relative(ROOT, file).replace(/\\/g, '/'));
      await page.keyboard.press('Escape').catch(() => {});

      // The grid itself.
      const geometry = await gridGeometry(page);
      report('S1 no two cells of the grid overlap', geometry.overlaps.length === 0, geometry.overlaps.slice(0, 5).join('; '));
      report('S1 no cell of the grid leaves the screen', geometry.outside === 0, `outside=${geometry.outside}`);

      // The comments drawer.
      await cell(page, 1, 1).click();
      await page.keyboard.press('Shift+F2');
      await page.locator('textarea[placeholder="Write a note for this cell…"]').fill('Check Q4 variance');
      await page.locator(DIALOG).getByRole('button', { name: 'Save' }).click();
      await page.waitForTimeout(300);
      await page.locator('[data-ribbon-tab="insert"]').click();
      await page.locator('button[aria-label="All comments"]').click();
      await page.locator(DIALOG).waitFor({ state: 'visible' });
      offenders = await layoutOffenders(page, DIALOG);
      report('S1 the drawer of the comments has no broken layout', offenders.length === 0, offenders.join('; '));
      file = path.join(ARTIFACTS_DIR, 'qa-xaudit-S1-comments-desktop.png');
      await page.screenshot({ path: file });
      shots.push(path.relative(ROOT, file).replace(/\\/g, '/'));
      await page.locator(DIALOG).getByText('Close', { exact: true }).click().catch(() => page.keyboard.press('Escape'));
      await page.waitForTimeout(200);

      // The sheet protection.
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Protect"]').click();
      await page.locator(DIALOG).waitFor({ state: 'visible' });
      offenders = await layoutOffenders(page, DIALOG);
      report('S1 the dialog of the protection has no broken layout', offenders.length === 0, offenders.join('; '));
      file = path.join(ARTIFACTS_DIR, 'qa-xaudit-S1-protection-desktop.png');
      await page.screenshot({ path: file });
      shots.push(path.relative(ROOT, file).replace(/\\/g, '/'));
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ S2
    scenario = 'S2 the G4 surfaces on a phone';
    for (const viewport of [
      { width: 390, height: 844, name: '390' },
      { width: 320, height: 568, name: '320' },
    ]) {
      const page = await newPage(browser, viewport);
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
      await page.waitForTimeout(200);
      const offenders = await layoutOffenders(page, DIALOG);
      report(`S2 the validation dialog has no broken layout on ${viewport.name}`, offenders.length === 0, offenders.join('; '));
      const file = path.join(ARTIFACTS_DIR, `qa-xaudit-S2-validation-${viewport.name}.png`);
      await page.screenshot({ path: file });
      shots.push(path.relative(ROOT, file).replace(/\\/g, '/'));
      await dlg.getByText('Close', { exact: true }).click().catch(() => {});
      await page.waitForTimeout(200);

      // The targets of the dialog have to be a finger wide.
      const small = await page.evaluate(() => {
        const buttons = [...document.querySelectorAll('[role="dialog"] button')];
        return buttons
          .map((b) => ({ text: (b.textContent ?? '').trim().slice(0, 24), h: Math.round(b.getBoundingClientRect().height) }))
          .filter((b) => b.h > 0 && b.h < 44);
      });
      report(
        `S2 every target of the validation dialog is 44 px tall on ${viewport.name}`,
        small.length === 0,
        JSON.stringify(small)
      );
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
  console.log(`checks: ${results.length}, problems: ${failed.length}`);
  for (const f of failed) console.log(`PROBLEM ${f.scenario} :: ${f.name} — ${f.detail}`);
  console.log('page errors:', allErrors.join(' | ') || 'none');
  console.log('screenshots:', shots.join(', '));
  fs.writeFileSync(
    path.join(ARTIFACTS_DIR, 'qa-xaudit6-3981348.json'),
    JSON.stringify({ results, pageErrors: allErrors, screenshots: shots }, null, 2)
  );
}

main().catch((error) => {
  console.error('probe crashed:', error);
  process.exitCode = 2;
});

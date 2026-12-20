#!/usr/bin/env node
/**
 * scripts/qa-xaudit3-3981348.mjs — the corrected verification run of the G4 audit.
 *
 * The second run (qa-xaudit2) left three questions open: the delete key still had the
 * notice of the paste on screen, the merged block was still inside the window, and the
 * undo had taken the protection off before the goal seek ran. This run answers them.
 *
 *   W1  protected sheet: the delete key alone (the notice is taken away first)
 *   W2  virtualization: hiding the whole window leaves the grid empty
 *   W3  virtualization: a merged block whose anchor really left the window
 *   W4  virtualization: the cursor after a step (the name box says where it is)
 *   W5  protected sheet: goal seek and text to columns, the lock still on
 */
import fs from 'node:fs';
import path from 'node:path';
import { collectPageErrors, launchChromium, openApp, startServer } from './lib/harness.mjs';

const ROOT = process.cwd();
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts');
const PORT = 4197;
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

/** Takes the standing notice off the screen. */
async function dismissNotice(page) {
  await page.keyboard.press('Escape').catch(() => {});
  await page.locator('[role="alert"]').first().click().catch(() => {});
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    document.querySelectorAll('[role="alert"]').forEach((el) => el.remove());
  });
  await page.waitForTimeout(100);
}

const noticeText = async (page) => {
  const el = page.locator('[role="alert"]').first();
  if ((await el.count()) === 0) return '';
  return (await el.innerText().catch(() => '')).trim();
};

async function protectSheet(page) {
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator('button[aria-label="Protect"]').click();
  const dlg = page.locator(DIALOG);
  await dlg.waitFor({ state: 'visible' });
  await dlg.getByRole('button', { name: 'Protect Sheet' }).click();
  await dlg.waitFor({ state: 'detached' }).catch(() => {});
  await page.waitForTimeout(250);
}

const isProtected = async (page) => (await page.locator('.og-protected-badge').count()) > 0;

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
    // ------------------------------------------------------------------ W1
    scenario = 'W1 protected sheet: the delete key on its own';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await typeIntoCell(page, 0, 0, 'Ada');
      await protectSheet(page);
      await dismissNotice(page);
      report('W1 the sheet is protected', await isProtected(page), '');
      const before = errors.length;

      await cell(page, 0, 0).click();
      await page.keyboard.press('Delete');
      await page.waitForTimeout(600);
      const raised = errors.slice(before);
      const notice = await noticeText(page);
      report('W1 the delete key raises an uncaught error', raised.length > 0, raised.join(' | ') || 'none');
      report('W1 the delete key shows no refusal to the user', notice.length === 0, `notice="${notice}"`);
      report('W1 the cell keeps its value', (await cellText(page, 0, 0)).includes('Ada'), await cellText(page, 0, 0));
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-W1-protected-delete.png') });

      // The same refusal the paste gives, for the comparison the issue names.
      await dismissNotice(page);
      const beforePaste = errors.length;
      await pasteText(page, 'Mallory');
      await page.waitForTimeout(500);
      const pasteNotice = await noticeText(page);
      const pasteErrors = errors.slice(beforePaste);
      report(
        'W1 the paste shows the refusal and raises no error',
        pasteNotice.length > 0 && pasteErrors.length === 0,
        `notice="${pasteNotice}" errors=${pasteErrors.join('|')}`
      );
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ W2
    scenario = 'W2 virtualization: hiding the whole window';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await pasteText(page, Array.from({ length: 120 }, (_, i) => `Row${i + 1}`).join('\n'));
      const before = await page.evaluate(() => ({
        rendered: document.querySelectorAll('[role="grid"] tbody tr[data-row]').length,
        scrollHeight: Math.round(document.querySelector('.og-grid-viewport').scrollHeight),
      }));
      report('W2 the sheet shows a window of its rows', before.rendered < 120, JSON.stringify(before));

      // Hide the rows of the window one after the other, the way a user does it.
      let hidden = 0;
      for (let i = 0; i < 45; i += 1) {
        const head = page.locator('[role="grid"] tbody tr[data-row] th').first();
        if ((await head.count()) === 0) break;
        await head.click({ button: 'right' }).catch(() => {});
        const item = page.locator('.og-context-menu, [role="menu"]').first().getByText(/Hide Rows/i).first();
        if ((await item.count()) === 0) break;
        await item.click().catch(() => {});
        await page.waitForTimeout(90);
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
          hidden: document.querySelectorAll('[role="grid"] tbody tr[data-row]').length,
          rendered: rows.length,
          min: rows.length ? Math.min(...rows) : null,
          max: rows.length ? Math.max(...rows) : null,
          scrollTop: Math.round(vp.scrollTop),
          scrollHeight: Math.round(vp.scrollHeight),
          bodyText: (document.querySelector('[role="grid"] tbody')?.innerText ?? '').trim(),
        };
      });
      report('W2 the rows were hidden', hidden >= 30, `hidden=${hidden}`);
      report(
        'W2 the grid still shows the rows that are left',
        after.rendered > 0,
        JSON.stringify({ ...after, bodyText: after.bodyText.slice(0, 40) })
      );
      report(
        'W2 the scrollbar still measures the whole sheet',
        after.scrollHeight >= 120 * 20,
        `scrollHeight=${after.scrollHeight}`
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-W2-hidden-window.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ W3
    scenario = 'W3 virtualization: a merged block whose anchor left the window';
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

      // Scroll deep enough that the anchor (row 9) really leaves the window.
      await page.locator('.og-grid-viewport').evaluate((el) => {
        el.scrollTop = 20 * 26;
      });
      await page.waitForTimeout(600);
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
        const window = rows.map((r) => r.row);
        return {
          anchorRendered: !!anchor,
          windowMin: window.length ? Math.min(...window) : null,
          windowMax: window.length ? Math.max(...window) : null,
          rows: rows.filter((r) => r.row >= 8 && r.row <= 22).slice(0, 4),
        };
      });
      report(
        'W3 the anchor of the block left the window',
        geo.anchorRendered === false,
        JSON.stringify({ anchorRendered: geo.anchorRendered, window: [geo.windowMin, geo.windowMax] })
      );
      const rowA = geo.rows.find((r) => r.row === 10);
      const rowB = geo.rows.find((r) => r.row === 12);
      report(
        'W3 the columns of the rows inside the block still line up',
        !rowA || !rowB ? false : rowA.cells[0]?.x === rowB.cells[0]?.x,
        JSON.stringify({ row10: rowA?.cells.slice(0, 3), row12: rowB?.cells.slice(0, 3) })
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-W3-merged-edge.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ W4
    scenario = 'W4 virtualization: the cursor after a step';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await pasteText(page, Array.from({ length: 300 }, (_, i) => `Row${i + 1}`).join('\n'));
      await cell(page, 0, 0).click();
      await page.locator('.og-grid-viewport').evaluate((el) => {
        el.scrollTop = 1200;
      });
      await page.waitForTimeout(500);
      await page.locator('.og-grid-viewport').focus();
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(600);
      const after = await page.evaluate(() => {
        const vp = document.querySelector('.og-grid-viewport');
        const v = vp.getBoundingClientRect();
        const active = document.querySelector('[role="gridcell"].is-active');
        const a = active?.getBoundingClientRect();
        const nameBox = document.querySelector('.og-namebox input, input[aria-label*="Name" i], .og-name-box input');
        return {
          scrollTop: Math.round(vp.scrollTop),
          activeRendered: !!active,
          activeRow: active?.getAttribute('data-row') ?? null,
          nameBox: nameBox?.value ?? null,
          vpTop: Math.round(v.top),
          vpBottom: Math.round(v.bottom),
          inside: a ? a.top >= v.top - 1 && a.bottom <= v.bottom + 1 : false,
        };
      });
      report(
        'W4 the cursor is drawn after the step',
        after.activeRendered === true,
        JSON.stringify(after)
      );
      report(
        'W4 the cursor stays inside the viewport',
        after.inside === true,
        JSON.stringify(after)
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-W4-cursor.png') });
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ W5
    scenario = 'W5 protected sheet: goal seek and text to columns';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await typeIntoCell(page, 0, 0, '10');
      await typeIntoCell(page, 1, 0, 'Linus');
      await protectSheet(page);
      await dismissNotice(page);
      report('W5 the sheet is protected', await isProtected(page), '');

      // goal seek
      await cell(page, 0, 0).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Goal Seek"]').click();
      const gs = page.locator(DIALOG);
      await gs.waitFor({ state: 'visible' });
      await gs.getByLabel('To value').fill('60').catch(() => {});
      await gs.getByLabel('By changing cell').fill('A1').catch(() => {});
      await gs.getByRole('button', { name: 'OK' }).click().catch(() => {});
      await page.waitForTimeout(700);
      const afterGoal = await cellText(page, 0, 0);
      const goalNotice = await noticeText(page);
      report(
        'W5 the goal seek does not write into a protected sheet',
        afterGoal.trim() === '10',
        `cell="${afterGoal}" notice="${goalNotice}"`
      );
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(300);

      // text to columns
      await cell(page, 1, 0).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Text to Cols"]').click();
      const ttc = page.locator(DIALOG);
      await ttc.waitFor({ state: 'visible' });
      const next = ttc.getByRole('button', { name: /Next|Step 2/i }).first();
      if ((await next.count()) > 0) {
        await next.click().catch(() => {});
        await page.waitForTimeout(300);
      }
      const finish = ttc.getByRole('button', { name: /Finish|OK|Apply/i }).first();
      if ((await finish.count()) > 0) {
        await finish.click().catch(() => {});
        await page.waitForTimeout(600);
      }
      const afterTtc = await cellText(page, 1, 0);
      const ttcNotice = await noticeText(page);
      report(
        'W5 the text to columns does not write into a protected sheet',
        afterTtc.trim() === 'Linus',
        `cell="${afterTtc}" notice="${ttcNotice}"`
      );

      // remove duplicates
      await dismissNotice(page);
      await cell(page, 0, 0).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Duplicates"]').click();
      const rd = page.locator(DIALOG);
      await rd.waitFor({ state: 'visible' });
      const apply = rd.getByRole('button', { name: /Remove|OK|Apply/i }).first();
      if ((await apply.count()) > 0) {
        await apply.click().catch(() => {});
        await page.waitForTimeout(600);
      }
      const afterRd = await cellText(page, 1, 0);
      report(
        'W5 the remove duplicates does not write into a protected sheet',
        afterRd.trim() === 'Linus',
        `cell="${afterRd}"`
      );
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'qa-xaudit-W5-protected-tools.png') });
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
    path.join(ARTIFACTS_DIR, 'qa-xaudit3-3981348.json'),
    JSON.stringify({ results, pageErrors: allErrors }, null, 2)
  );
}

main().catch((error) => {
  console.error('probe crashed:', error);
  process.exitCode = 2;
});

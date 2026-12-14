#!/usr/bin/env node
/**
 * scripts/buyer-veto.mjs — the buyer's veto against the production build
 *
 * Every objection below is refuted by the built app in a real browser, not by reading code: the grid
 * renders and takes input, formulas are evaluated and cross-checked against HyperFormula in Node, the
 * command palette offers the exports first, the downloads are real workbooks, no export freezes the
 * page, the layout holds on every width, a sort keeps a table whole, from top to bottom and from
 * left to right, the charts draw the values the sheet holds and keep their look, the names are
 * refused with a sentence, follow their sheet into other letters and survive their file, the bar
 * of the commands is one row at every width, in English as in German.
 * One upheld veto fails the gate.
 * Run `npm run build` first.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  ARTIFACTS_DIR,
  activeCellVisible,
  check,
  collectPageErrors,
  launchChromium,
  layoutOffenders,
  openApp,
  openSampleApp,
  startServer,
} from './lib/harness.mjs';
import { GRID_OBJECTIONS } from './lib/gridObjections.mjs';
import { FILE_OBJECTIONS } from './lib/fileObjections.mjs';
import { SORT_OBJECTIONS } from './lib/sortObjections.mjs';
import { KEYBOARD_OBJECTIONS } from './lib/keyboardObjections.mjs';
import { PASTE_SPECIAL_OBJECTIONS } from './lib/pasteSpecialObjections.mjs';
import { HIDDEN_OBJECTIONS } from './lib/hiddenObjections.mjs';
import { CURRENCY_OBJECTIONS } from './lib/currencyObjections.mjs';
import { SORT_ACROSS_OBJECTIONS } from './lib/sortAcrossObjections.mjs';
import { HIDDEN_CHORD_OBJECTIONS } from './lib/hiddenChordObjections.mjs';
import { ROW_HEIGHT_OBJECTIONS } from './lib/rowHeightObjections.mjs';
import { CUT_MOVE_OBJECTIONS } from './lib/cutMoveObjections.mjs';
import { MOVE_FORMULA_OBJECTIONS } from './lib/moveFormulaObjections.mjs';
import { FILL_OBJECTIONS } from './lib/fillObjections.mjs';
import { FILL_REACH_OBJECTIONS } from './lib/fillReachObjections.mjs';
import { CHART_VALUE_OBJECTIONS } from './lib/chartValueObjections.mjs';
import { CHART_LOOK_OBJECTIONS } from './lib/chartLookObjections.mjs';
import { NAMES_OBJECTIONS } from './lib/namesObjections.mjs';
import { NAMES_FILE_OBJECTIONS } from './lib/namesFileObjections.mjs';
import { PRINT_OBJECTIONS } from './lib/printObjections.mjs';
import { TOP_BAR_OBJECTIONS } from './lib/topBarObjections.mjs';
import { WAVE_OBJECTIONS } from './lib/waveObjections.mjs';
import { CONDITIONAL_G3_OBJECTIONS } from './lib/conditionalG3Objections.mjs';

const PORT = 4181;
const SCREENS = [
  [320, 640],
  [360, 740],
  [390, 844],
  [640, 900],
  [641, 900],
  [700, 900],
  [767, 900],
  [768, 900],
  [820, 900],
  [1024, 768],
  [1440, 900],
];

/** BV-07: the built app holds at every width between a small phone and a desktop. */
async function layoutHolds(_page, _input, browser, baseUrl, errors) {
  // A fresh page per screen: a window that shrinks does not move the cursor, a new visit does.
  for (const [width, height] of SCREENS) {
    // The selectors below speak English; a German system locale must not flip the UI under them.
    const context = await browser.newContext({ viewport: { width, height }, locale: 'en-US' });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);
    try {
      await openApp(page, baseUrl);
      await page.waitForSelector('[data-testid="empty-starter-hint"]');
      const offenders = await layoutOffenders(page);
      check(offenders.length === 0, `Broken layout at ${width}x${height}: ${offenders.join('; ')}`);
      check(await activeCellVisible(page), `${width}x${height}: the active cell is off screen on first load`);
    } finally {
      errors.push(...pageErrors);
      await context.close();
    }
  }
  const sizes = SCREENS.map(([width, height]) => `${width}x${height}`).join(', ');
  return `no broken layout at ${sizes}; the cursor is on screen on every first load`;
}

const VETOES = [
  ...GRID_OBJECTIONS,
  ...FILE_OBJECTIONS,
  {
    id: 'BV-07',
    objection: 'The layout breaks on a phone or a narrow window',
    run: layoutHolds,
    ownContexts: true,
  },
  ...SORT_OBJECTIONS,
  ...KEYBOARD_OBJECTIONS,
  ...PASTE_SPECIAL_OBJECTIONS,
  ...HIDDEN_OBJECTIONS,
  ...HIDDEN_CHORD_OBJECTIONS,
  ...CURRENCY_OBJECTIONS,
  ...SORT_ACROSS_OBJECTIONS,
  ...ROW_HEIGHT_OBJECTIONS,
  ...CUT_MOVE_OBJECTIONS,
  ...MOVE_FORMULA_OBJECTIONS,
  ...FILL_OBJECTIONS,
  ...FILL_REACH_OBJECTIONS,
  ...CHART_VALUE_OBJECTIONS,
  ...CHART_LOOK_OBJECTIONS,
  ...NAMES_OBJECTIONS,
  ...NAMES_FILE_OBJECTIONS,
  ...PRINT_OBJECTIONS,
  ...TOP_BAR_OBJECTIONS,
  ...WAVE_OBJECTIONS,
  ...CONDITIONAL_G3_OBJECTIONS,
];

/** Runs one objection against a fresh browser profile; an objection that survives says why. */
async function runVeto(browser, baseUrl, veto, input) {
  const errors = [];
  const context = veto.ownContexts
    ? null
    : await browser.newContext({
        viewport: { width: 1440, height: 900 },
        acceptDownloads: true,
        locale: 'en-US',
      });
  const page = context ? await context.newPage() : null;
  // The page's log is read before its context closes: closing it would count as an error.
  const pageErrors = page ? collectPageErrors(page) : [];
  try {
    if (page) await openSampleApp(page, baseUrl);
    const output = await veto.run(page, input, browser, baseUrl, errors);
    errors.push(...pageErrors);
    check(errors.length === 0, `Browser log:\n${errors.join('\n')}`);
    return {
      id: veto.id,
      objection: veto.objection,
      verdict: 'OVERRULED',
      evidence: typeof output === 'string' ? output : output.evidence,
      output,
    };
  } catch (error) {
    const log = [...errors, ...pageErrors];
    const browserLog = log.length ? `\nBrowser log: ${log.join(' | ')}` : '';
    return { id: veto.id, objection: veto.objection, verdict: 'UPHELD', evidence: `${error.message}${browserLog}` };
  } finally {
    if (context) await context.close();
  }
}

async function main() {
  check(
    fs.existsSync(path.join(process.cwd(), 'dist', 'index.html')),
    'Run `npm run build` first: the veto gate tests the production bundle.'
  );
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const server = await startServer('preview', PORT);
  let browser;
  try {
    browser = await launchChromium();
    console.log(`Buyer veto against the production build at ${server.baseUrl}`);
    const results = [];
    const timings = {};
    let downloads = null;
    for (const veto of VETOES) {
      const result = await runVeto(browser, server.baseUrl, veto, downloads);
      // The downloads one objection captured are the next one's subject.
      if (result.output?.files) downloads = result.output.files;
      if (result.output?.timings) Object.assign(timings, result.output.timings);
      results.push(result);
      console.log(`  ${result.id}  ${result.verdict}  ${result.objection}`);
      for (const line of result.evidence.split('\n')) console.log(`         ${line}`);
    }
    const upheld = results.filter((result) => result.verdict === 'UPHELD').length;
    const tally = `${results.length - upheld} of ${results.length} objections overruled`;
    console.log(upheld === 0 ? `Result: PASS — ${tally}` : `Result: FAIL — ${upheld} upheld, ${tally}`);
    console.log(
      JSON.stringify(
        {
          status: upheld === 0 ? 'PASS' : 'FAIL',
          vetoes: results.map(({ id, verdict }) => ({ id, verdict })),
          timings,
        },
        null,
        2
      )
    );
    if (upheld > 0) process.exitCode = 1;
  } finally {
    await browser?.close();
    server.stop();
  }
}

// A page that dies mid-action leaves a stray rejection inside Playwright; keep it instead of crashing wordlessly.
const strayRejections = [];
process.on('unhandledRejection', (err) => strayRejections.push(err?.message ?? String(err)));
process.on('exit', () => {
  if (strayRejections.length > 0) {
    console.error(`[BUYER-VETO] FAIL: unhandled rejection: ${strayRejections.join(' | ')}`);
    process.exitCode = 1;
  }
});

main().catch((err) => {
  console.error('[BUYER-VETO] FAIL:', err.message);
  process.exit(1);
});

/**
 * scripts/lib/chartProof.mjs — the charts a user adds in the visual proof: the list of the kinds
 * whole inside the window, a chart of every kind over the block it was added from, and adding
 * and removing as steps of the undo history. The look, the saved picture and the way through a
 * file have a module of their own.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS_DIR, check, clippedTexts, hiddenBelow, layoutOffenders } from './harness.mjs';
import { cell, typeRows } from './grid.mjs';
import {
  BODY,
  FORM,
  KIND_LINE,
  KINDS,
  MENU,
  PICTURE,
  RAIL,
  cardAt,
  lettersOf,
  marksOf,
  openCharts,
  undo,
} from './charts.mjs';
import { formatChart, roundTrip, savePicture } from './chartFormatProof.mjs';

const ROW = 30;

/** The parts that tell the picture of a kind from the pictures of the other kinds. */
const DRAWN = {
  bar: { bar: 8 },
  stackedBar: { bar: 8 },
  line: { line: 2, point: 8 },
  combo: { bar: 4, line: 1, point: 4 },
  pie: { slice: 4 },
  radar: { polygon: 2, spoke: 4 },
  scatter: { point: 10 },
  bubble: { bubble: 5 },
  area: { area: 2, line: 2 },
  stackedArea: { area: 2 },
  doughnut: { slice: 4 },
};

// Two blocks beside the sample ledger, both from column H on. The first column of the first
// block names the categories; the one of the second holds numbers, which a scatter or a bubble
// chart needs to place its marks along the x axis.
export const COLUMN = 7;
export const BLOCKS = [
  [0, ['Region', 'Revenue', 'Cost']],
  [1, ['North', '120', '80']],
  [2, ['South', '150', '90']],
  [3, ['East', '170', '95']],
  [4, ['West', '200', '110']],
  [7, ['Speed', 'Distance', 'Weight']],
  [8, ['10', '5', '1']],
  [9, ['20', '9', '2']],
  [10, ['30', '14', '4']],
  [11, ['40', '20', '3']],
  [12, ['50', '26', '5']],
];
/** A block as the interface names it and where its corners lie: [name, first cell, last cell]. */
export const BY_CATEGORY = ['H1:J5', [0, COLUMN], [4, COLUMN + 2]];
export const BY_NUMBER = ['H8:J13', [7, COLUMN], [12, COLUMN + 2]];

/** Selects a block from its first cell to its last, the way a user drags across it. */
export async function select(page, [, first, last]) {
  await cell(page, first[0], first[1]).click();
  await cell(page, last[0], last[1]).click({ modifiers: ['Shift'] });
}

/**
 * Opens the list of the kinds and checks it where it hangs: it offers the eight kinds in
 * their order with their names, cuts off no entry, keeps its rows as tall as they are, and,
 * where no side of its button holds it whole, scrolls to its last kind inside the window.
 */
async function openKinds(page, shoot, name) {
  await page.locator('[data-menu="chart-add"]').click();
  await page.locator(MENU).waitFor({ state: 'visible' });
  if (name) await shoot(page, name, MENU);
  const offered = await page
    .locator(`${MENU} [data-kind]`)
    .evaluateAll((items) => items.map((item) => [item.dataset.kind, item.textContent.trim()]));
  const expected = Object.entries(KINDS).map(([kind, [label]]) => [kind, label]);
  check(
    JSON.stringify(offered) === JSON.stringify(expected),
    `The list of the kinds offers ${JSON.stringify(offered)} instead of ${JSON.stringify(expected)}`
  );
  const cut = await clippedTexts(page, '.og-menu-item');
  check(cut.length === 0, `The list of the kinds cuts off an entry: ${cut.join(', ')}`);
  const expectedRow = await page.evaluate(
    (base) => (window.innerWidth <= 640 || window.innerHeight <= 480 ? 44 : base),
    ROW
  );
  const rows = await page
    .locator('.og-menu-item')
    .evaluateAll((items) => [...new Set(items.map((item) => Math.round(item.getBoundingClientRect().height)))]);
  check(
    rows.join() === String(expectedRow),
    `The list of the kinds squeezes its rows to ${rows.join(', ')}px where they are ${expectedRow}px`
  );
  const offenders = await layoutOffenders(page, MENU);
  check(offenders.length === 0, `The list of the kinds breaks the layout: ${offenders.join('; ')}`);
  await page.locator(MENU).evaluate((list) => {
    list.scrollTop = list.scrollHeight;
  });
  const hidden = await hiddenBelow(page, MENU, `${MENU} [data-kind]:last-child`);
  check(hidden === 0, `The list of the kinds leaves its last kind ${hidden}px below its rim`);
  await page.keyboard.press('Escape');
  await page.locator(MENU).waitFor({ state: 'detached' });
}

/** Adds a chart of a kind over the selection and returns its card, the one at `place`. */
export async function addChart(page, kind, place) {
  await page.locator('[data-menu="chart-add"]').click();
  await page.locator(`${MENU} [data-kind="${kind}"]`).click();
  const card = cardAt(page, place);
  await card.locator(PICTURE).waitFor({ state: 'visible' });
  return card;
}

/** Checks that no letter of the chart stands in another and that none reaches past the edge of its picture. */
async function lettersApart(card, what) {
  const { crowded, beyond } = await lettersOf(card);
  const faults = [...crowded, ...beyond.map((said) => `${said} past the edge`)];
  check(faults.length === 0, `The letters of ${what} stand ${faults.join(', ')}`);
}

/**
 * Adds a chart of a kind and checks it against the block it was added from: it draws what
 * tells its kind, its letters keep apart, it is titled after the block until the user gives
 * it a title, and the line under it names its kind. Takes its picture in the rail.
 */
async function chartOf(page, shoot, prefix, kind, place, block) {
  const [label, shot] = KINDS[kind];
  const card = await addChart(page, kind, place);
  const count = await marksOf(card);
  for (const [mark, number] of Object.entries(DRAWN[kind])) {
    check(count[mark] === number, `A ${kind} chart over ${block[0]} draws ${count[mark] ?? 0} "${mark}" parts instead of ${number}`);
  }
  check(!count.empty, `A ${kind} chart over ${block[0]} shows the empty frame although the block holds numbers`);
  await lettersApart(card, `a ${kind} chart over ${block[0]}`);
  // A bar chart stands the series of a category side by side; a stacked one piles them on a single bar.
  if (kind === 'bar' || kind === 'stackedBar') {
    const places = await card
      .locator('[data-mark="bar"]')
      .evaluateAll((bars) => new Set(bars.map((bar) => bar.getAttribute('x'))).size);
    check(places === DRAWN[kind].bar / (kind === 'bar' ? 1 : 2), `A ${kind} chart stands its 8 bars at ${places} places`);
  }
  if (kind === 'radar') {
    // A radar is round: its picture is as tall as it is wide, or the radar stays small in a flat one.
    const [wide, tall] = await card.locator(PICTURE).evaluate((svg) => [svg.viewBox.baseVal.width, svg.viewBox.baseVal.height]);
    check(wide === tall, `The picture of a radar is ${wide}x${tall} units instead of as tall as it is wide`);
  }
  const [title, named] = [await card.locator(PICTURE).getAttribute('aria-label'), await card.locator(KIND_LINE).textContent()];
  check(title === block[0], `A new ${kind} chart is titled "${title}" instead of "${block[0]}"`);
  check(named === label, `The line under a new ${kind} chart names it "${named}" instead of "${label}"`);
  await card.scrollIntoViewIfNeeded();
  await shoot(page, `${prefix}chart-${shot}`, RAIL);
}

/**
 * The charts of the sheet on the page given; `prefix` names the pictures the way the other
 * proofs do. A desktop also writes the workbook to an XLSX and an ODS file and reads its charts
 * back. A phone is turned sideways too, where the rail has little height and the list of the
 * kinds has to scroll inside the window. Returns what was saved as a picture.
 */
export async function chartProof(page, shoot, prefix = '') {
  const desktop = await page.evaluate(() => window.innerWidth > 768);
  // A phone holds the bar, the area and the doughnut beside it, so the bubble lands one place further.
  const last = desktop ? 10 : 3;
  await typeRows(page, COLUMN, BLOCKS);
  await select(page, BY_CATEGORY);
  await openCharts(page);
  await page.getByText('No chart yet', { exact: false }).waitFor({ state: 'visible' });
  await shoot(page, `${prefix}chart-rail`, RAIL);
  await openKinds(page, shoot, `${prefix}chart-kinds`);
  await chartOf(page, shoot, prefix, 'bar', 0, BY_CATEGORY);
  if (desktop) {
    await chartOf(page, shoot, prefix, 'stackedBar', 1, BY_CATEGORY);
    await chartOf(page, shoot, prefix, 'line', 2, BY_CATEGORY);
    await chartOf(page, shoot, prefix, 'combo', 3, BY_CATEGORY);
    await chartOf(page, shoot, prefix, 'pie', 4, BY_CATEGORY);
    await chartOf(page, shoot, prefix, 'radar', 5, BY_CATEGORY);
    await chartOf(page, shoot, prefix, 'area', 6, BY_CATEGORY);
    await chartOf(page, shoot, prefix, 'stackedArea', 7, BY_CATEGORY);
    await chartOf(page, shoot, prefix, 'doughnut', 8, BY_CATEGORY);
  } else {
    // The wave of the pivot asks for the area and the doughnut at a phone width too.
    await chartOf(page, shoot, prefix, 'area', 1, BY_CATEGORY);
    await chartOf(page, shoot, prefix, 'doughnut', 2, BY_CATEGORY);
    // The card of a doughnut stands taller than the rail of a phone, and its legend is the only
    // thing that names its slices: scrolled to the end of the card, the legend lies whole inside the rail.
    const doughnut = cardAt(page, 2);
    await doughnut.evaluate((card) => {
      const body = card.closest('.og-inspector-body');
      body.scrollTop += card.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom;
    });
    const [rail, named] = [await page.locator(BODY).boundingBox(), await doughnut.locator('[data-mark="legend"]').last().boundingBox()];
    check(
      named.y >= rail.y && named.y + named.height <= rail.y + rail.height,
      'The last entry of the legend of a doughnut lies outside the rail of a phone, scrolled to the end of its card'
    );
    await shoot(page, `${prefix}chart-doughnut-legend`, RAIL);
  }
  await select(page, BY_NUMBER);
  if (desktop) await chartOf(page, shoot, prefix, 'scatter', 9, BY_NUMBER);
  // Adding a chart is a step of the undo history, as is removing one.
  await addChart(page, 'bubble', last);
  await undo(page);
  await cardAt(page, last).waitFor({ state: 'detached' });
  await select(page, BY_NUMBER);
  await chartOf(page, shoot, prefix, 'bubble', last, BY_NUMBER);
  await cardAt(page, last).getByRole('button', { name: 'Remove this chart' }).click();
  await cardAt(page, last).waitFor({ state: 'detached' });
  await undo(page);
  await cardAt(page, last).waitFor({ state: 'visible' });

  const formatted = desktop ? 3 : 0;
  const { card, form } = await formatChart(page, formatted);
  await lettersApart(card, 'the formatted chart');
  if (desktop) {
    await card.scrollIntoViewIfNeeded();
    await shoot(page, 'chart-formatting', RAIL);
  } else {
    await form.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    await shoot(page, `${prefix}chart-formatting`, RAIL);
    // The form is taller than the rail of a phone: scrolled to its end it lies whole inside the rail.
    await page.locator(BODY).evaluate((body) => {
      body.scrollTop = body.scrollHeight;
    });
    const hidden = await hiddenBelow(page, BODY, FORM);
    check(hidden === 0, `The form of the chart ends ${hidden}px below the rim of the rail`);
    await card.getByRole('button', { name: 'Format this chart' }).click();
    await card.scrollIntoViewIfNeeded();
    await shoot(page, `${prefix}chart-format`, RAIL);
  }
  const { bytes, ...picture } = await savePicture(page, formatted);
  fs.writeFileSync(path.join(ARTIFACTS_DIR, `proof-${prefix}chart-export.png`), bytes);

  if (desktop) {
    await roundTrip(page, shoot);
  } else {
    // Turned sideways, a phone keeps the rail beside the grid with little height left under its head.
    await page.setViewportSize({ width: 844, height: 390 });
    await openKinds(page, shoot, `${prefix}chart-kinds-landscape`);
    await page.setViewportSize({ width: 640, height: 360 });
    await openKinds(page, shoot, null);
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await page.locator('button[aria-label="Close the charts"]').click();
  return picture;
}

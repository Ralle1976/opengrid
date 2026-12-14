/**
 * scripts/lib/charts.mjs — the charts of the sheet the way a user finds them: the rail that
 * holds them, the list that adds one, what a chart draws, and the names the interface gives.
 */
import { cell } from './grid.mjs';

export const RAIL = 'aside[aria-label="Charts of the sheet"]';
export const BODY = '.og-inspector-body';
export const MENU = '[role="menu"]';
export const CARD = '.og-chart-card';
export const PICTURE = 'svg.og-chart-svg';
export const FORM = '.og-chart-form';
/** The line under the picture of a chart that names its kind. */
export const KIND_LINE = '.og-chart-card-kind';
// The colour the proof gives the series Revenue; paintedBars counts what wears it.
const CHOSEN = '#7d6a9a';

/** Every kind of chart, in the order the list offers it: the name the interface gives it and the name of its picture. */
export const KINDS = {
  bar: ['Bar chart', 'bar'],
  stackedBar: ['Stacked bar chart', 'stacked-bar'],
  line: ['Line chart', 'line'],
  combo: ['Combo chart', 'combo'],
  pie: ['Pie chart', 'pie'],
  radar: ['Radar chart', 'radar'],
  scatter: ['Scatter chart', 'scatter'],
  bubble: ['Bubble chart', 'bubble'],
  area: ['Area chart', 'area'],
  stackedArea: ['Stacked area chart', 'stacked-area'],
  doughnut: ['Doughnut chart', 'doughnut'],
};
/** The kinds in the order they appear in the rail (matches the order charts are added in chartProof).
 * These match the i18n keys in workbench.ts (lowercase "chart"). */
export const RAIL_KINDS = [
  'Bar chart',
  'Stacked bar chart',
  'Line chart',
  'Combo chart',
  'Pie chart',
  'Radar chart',
  'Area chart',
  'Stacked area chart',
  'Doughnut chart',
  'Scatter chart',
  'Bubble chart',
];
/** The kinds as they appear in the rail, joined for the round-trip check. */
export const ALL_KINDS = RAIL_KINDS.join(', ');

export const cardAt = (page, place) => page.locator(CARD).nth(place);

/** The kinds of every chart in the rail, one after the other. */
export const kindsInRail = async (page) => (await page.locator(`${CARD} ${KIND_LINE}`).allTextContents()).join(', ');

/** How many parts of each mark a chart draws: its bars, its points, what stands around them. */
export const marksOf = (card) =>
  card.locator(PICTURE).evaluate((svg) => {
    const count = {};
    for (const part of svg.querySelectorAll('[data-mark]')) count[part.dataset.mark] = (count[part.dataset.mark] ?? 0) + 1;
    return count;
  });

/** How many bars of a chart wear the colour the proof gave the series Revenue. */
export const paintedBars = (card) =>
  card
    .locator('[data-mark="bar"]')
    .evaluateAll((bars, chosen) => bars.filter((bar) => bar.getAttribute('fill')?.toLowerCase() === chosen).length, CHOSEN);

/**
 * Where the letters of a chart stand, measured the way the page paints them: which run into
 * one another, and which reach past the edge of their picture, where they are cut off.
 */
export const lettersOf = (card) =>
  card.locator(PICTURE).evaluate((svg) => {
    const frame = svg.getBoundingClientRect();
    const unit = frame.width / svg.viewBox.baseVal.width;
    const boxes = [...svg.querySelectorAll('text')].map((text) => {
      const room = text.getBoundingClientRect();
      return {
        said: text.textContent,
        // The room of a letter counts the height of its line and the air around it; what it paints lies a little inside.
        left: (room.left - frame.left) / unit + 1.5,
        top: (room.top - frame.top) / unit + 1.5,
        right: (room.right - frame.left) / unit - 1.5,
        bottom: (room.bottom - frame.top) / unit - 1.5,
      };
    });
    const crowded = [];
    for (const [index, one] of boxes.entries()) {
      for (const other of boxes.slice(index + 1)) {
        const across = Math.min(one.right, other.right) - Math.max(one.left, other.left);
        const down = Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top);
        if (across > 0.5 && down > 0.5) crowded.push(`"${one.said}" in "${other.said}"`);
      }
    }
    const { width, height } = svg.viewBox.baseVal;
    const beyond = boxes.filter((box) => box.left < 0 || box.right > width || box.top < 0 || box.bottom > height).map((box) => `"${box.said}"`);
    return { crowded, beyond };
  });

/** Opens the charts of the sheet unless they are open. */
export async function openCharts(page) {
  if (!(await page.locator(RAIL).isVisible())) {
    await page.locator('[data-ribbon-tab="insert"]').click();
    await page.locator('button[title="Charts of the sheet (Ctrl+Shift+C)"]').click();
  }
  await page.locator(RAIL).waitFor({ state: 'visible' });
}

/** One step back: the keys of the sheet undo the last change once the sheet has the focus. */
export async function undo(page) {
  await cell(page, 0, 0).click();
  await page.keyboard.press('Control+z');
}

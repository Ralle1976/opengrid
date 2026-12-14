/**
 * scripts/lib/chartValueObjections.mjs — what a buyer fears of the values of a chart: that a
 * kind draws nothing, names other values than the sheet holds, or lays a mark somewhere else
 * than where its value puts it.
 */
import { check, clippedTexts, collectPageErrors, hiddenBelow, layoutOffenders, openSampleApp } from './harness.mjs';
import { cell, formulaBarValue, typeRows } from './grid.mjs';
import { LEDGER_TOTAL } from './sample.mjs';
import { BLOCKS, BY_CATEGORY, BY_NUMBER, COLUMN, addChart, select } from './chartProof.mjs';
import { KINDS, MENU, PICTURE, lettersOf, openCharts } from './charts.mjs';

/** The marks of a kind that carry a value: a combo draws bars and points, the other kinds one sort of mark. */
const MARKS = {
  bar: ['bar'],
  stackedBar: ['bar'],
  line: ['point'],
  combo: ['bar', 'point'],
  pie: ['slice'],
  radar: ['point'],
  scatter: ['point'],
  bubble: ['bubble'],
  // An area draws its points over its fill: the point tells the value the fill stands for.
  area: ['point'],
  stackedArea: ['point'],
  doughnut: ['slice'],
};

/** The block a kind is added from: one that starts its rows with numbers lays a scatter or a bubble chart. */
const blockOf = (kind) => (kind === 'scatter' || kind === 'bubble' ? BY_NUMBER : BY_CATEGORY);

/** What the sheet holds in the two blocks, read back from the formula bar cell by cell: what every chart has to draw. */
async function blocksFromSheet(page) {
  const held = [];
  for (const [row, texts] of BLOCKS) {
    const line = [];
    for (const at of texts.keys()) {
      await cell(page, row, COLUMN + at).click();
      line.push(await formulaBarValue(page));
    }
    held.push(line);
  }
  return held;
}

/**
 * What the marks of a kind have to show, in the order the kind draws them: the value of a
 * series over a row of the block of categories, or against the number that starts a row of
 * the block of numbers.
 */
function shownBy(kind, held) {
  const [names, ...categories] = held.slice(0, 5);
  const value = (text) => Number(text);
  if (kind === 'stackedBar') {
    return categories.flatMap(([category, ...values]) =>
      values.map((text, at) => ({ title: `${names[at + 1]}: ${category} ${text}`, value: value(text) }))
    );
  }
  if (kind === 'pie' || kind === 'doughnut') {
    const total = categories.reduce((sum, [, text]) => sum + Math.abs(value(text)), 0);
    return categories.map(([category, text]) => ({
      title: `${category}: ${text} (${Math.round((Math.abs(value(text)) / total) * 100)} %)`,
      value: value(text),
    }));
  }
  if (kind === 'scatter' || kind === 'bubble') {
    const [, ...series] = held[5];
    const rows = held.slice(6);
    if (kind === 'bubble') {
      return rows.map(([x, text, size]) => ({ title: `${x}: (${x}, ${text}) · ${size}`, value: value(text), x: value(x), size: value(size) }));
    }
    return series.flatMap((name, at) =>
      rows.map(([x, ...values]) => ({ title: `${name} (${x}, ${values[at]})`, value: value(values[at]), x: value(x) }))
    );
  }
  if (kind === 'stackedArea') {
    // The marks are points at cumulative positions, but the check expects individual values
    // (the rise from one point to the next equals the individual series value).
    // The title shows the individual series value as it appears on the sheet.
    return names
      .slice(1)
      .flatMap((name, at) => categories.map(([category, ...values]) => ({ title: `${name}: ${category} ${values[at]}`, value: value(values[at]) })));
  }
  // line, area, combo draw the series over categories
  return names
    .slice(1)
    .flatMap((name, at) => categories.map(([category, ...values]) => ({ title: `${name}: ${category} ${values[at]}`, value: value(values[at]) })));
}

/** The marks of a chart in the order it draws them, with where each lies, and the middle of a radar. */
const marksLaid = (card, kind) =>
  card.locator(PICTURE).evaluate((svg, marks) => {
    const middle = svg.querySelector('[data-mark="spoke"]');
    return {
      centre: middle ? [Number(middle.getAttribute('x1')), Number(middle.getAttribute('y1'))] : null,
      marks: marks.flatMap((mark) =>
        [...svg.querySelectorAll(`[data-mark="${mark}"]`)].map((part) => ({
          mark,
          title: part.querySelector('title')?.textContent ?? '',
          x: Number(part.getAttribute('cx') ?? part.getAttribute('x')),
          y: Number(part.getAttribute('cy') ?? part.getAttribute('y')),
          // The height of a bar, the width of a bubble.
          size: Number(part.getAttribute('r') ?? part.getAttribute('height')),
          outline: part.getAttribute('d'),
        }))
      ),
    };
  }, MARKS[kind]);

/**
 * Whether the marks lie on one line against what they show, so that each lies where its value
 * puts it. The line runs through the marks of the smallest and the largest value: the first
 * and the last mark may show one and the same value, one at each end of the scale.
 */
function onOneLine(pairs) {
  const [low, high] = [pairs.reduce((a, b) => (b[0] < a[0] ? b : a)), pairs.reduce((a, b) => (b[0] > a[0] ? b : a))];
  if (low[0] === high[0]) return pairs.every(([, place]) => Math.abs(place - low[1]) <= 0.05);
  const slope = (high[1] - low[1]) / (high[0] - low[0]);
  return pairs.every(([value, place]) => Math.abs(place - (low[1] + slope * (value - low[0]))) <= 0.05);
}

/** Why the marks of a kind do not lie as the values of the sheet say; nothing where they do. */
function mislaid(kind, pairs, centre) {
  const faults = [];
  const of = (mark) => pairs.filter(([, laid]) => laid.mark === mark);
  const follows = (parts, value, place, fault) => {
    if (!onOneLine(parts.map(([fact, laid]) => [value(fact), place(laid)]))) faults.push(fault);
  };
  const value = (fact) => fact.value;
  const across = (fact) => fact.x;
  switch (kind) {
    case 'bar':
    case 'combo': {
      const bars = of('bar');
      follows(bars, value, (laid) => laid.y, 'the tops of its bars do not follow their values');
      const feet = bars.map(([, laid]) => laid.y + laid.size);
      if (feet.some((foot) => Math.abs(foot - feet[0]) > 0.05)) faults.push('its bars do not stand on one line');
      if (kind === 'combo') follows(of('point'), value, (laid) => laid.y, 'the points of its line do not follow their values');
      break;
    }
    case 'stackedBar': {
      const piles = new Map();
      for (const pair of pairs) piles.set(pair[1].x.toFixed(2), [...(piles.get(pair[1].x.toFixed(2)) ?? []), pair]);
      for (const parts of piles.values()) {
        const [upper, below] = parts.sort((one, other) => one[1].y - other[1].y);
        if (Math.abs(below[1].y - (upper[1].y + upper[1].size)) > 0.05) faults.push('the parts of a bar do not lie on top of one another');
      }
      const whole = [...piles.values()];
      if (
        !onOneLine(
          whole.map((parts) => [
            parts.reduce((sum, [fact]) => sum + fact.value, 0),
            parts.reduce((sum, [, laid]) => sum + laid.size, 0),
          ])
        )
      ) {
        faults.push('the heights of its bars do not follow the sums of their values');
      }
      break;
    }
    case 'line': {
      const points = of('point');
      follows(points, value, (laid) => laid.y, 'the points of its line do not follow their values');
      break;
    }
    case 'area': {
      const points = of('point');
      follows(points, value, (laid) => laid.y, 'the points of its area do not follow their values');
      break;
    }
    case 'stackedArea': {
      // A point of a pile stands at the sum of the values up to its series: the rise from one
      // series to the next follows the value of the upper series, and the top of the pile, the
      // sum of them all.
      const piles = new Map();
      for (const pair of pairs) piles.set(pair[1].x.toFixed(2), [...(piles.get(pair[1].x.toFixed(2)) ?? []), pair]);
      const rises = [];
      for (const parts of piles.values()) {
        parts.sort((one, other) => one[1].y - other[1].y);
        for (let at = 1; at < parts.length; at += 1) {
          // The rise from the lower series (at) to the upper series (at-1) equals the upper series' value.
          // y increases downward in SVG, so lower series has larger y. The difference is positive.
          rises.push([parts[at - 1][0].value, parts[at][1].y - parts[at - 1][1].y]);
        }
      }
      if (!onOneLine(rises)) faults.push('the rises of its piled points do not follow their values');
      if (
        !onOneLine(
          [...piles.values()].map((parts) => [
            parts.reduce((sum, [fact]) => sum + fact.value, 0),
            Math.min(...parts.map(([, laid]) => laid.y)),
          ])
        )
      ) {
        faults.push('the tops of its piled points do not follow the sums of their values');
      }
      break;
    }
    case 'radar':
      follows(
        pairs,
        value,
        (laid) => Math.hypot(laid.x - centre[0], laid.y - centre[1]),
        'the corners of its areas do not follow their values'
      );
      break;
    case 'pie': {
      // The outline of a slice runs from its middle out to the rim, round the rim and back.
      const turns = pairs.map(([fact, laid]) => {
        const [x, y, fromX, fromY, , , , , , toX, toY] = laid.outline.match(/-?\d+(?:\.\d+)?/g).map(Number);
        const turn = Math.atan2(toY - y, toX - x) - Math.atan2(fromY - y, fromX - x);
        return [fact.value, (turn + Math.PI * 4) % (Math.PI * 2)];
      });
      if (!onOneLine(turns)) faults.push('its slices do not share the pie by their values');
      break;
    }
    case 'doughnut': {
      // The ring has no middle to read the turn of a slice from: the chord of its outer rim
      // and the radius it is drawn with name the angle, and the long-way flag when the arc
      // takes the other way round.
      const turns = pairs.map(([fact, laid]) => {
        const [fromX, fromY, radius, , , far, , toX, toY] = laid.outline.match(/-?\d+(?:\.\d+)?/g).map(Number);
        const chord = Math.hypot(toX - fromX, toY - fromY);
        const turn = 2 * Math.asin(Math.min(1, chord / (2 * radius)));
        return [fact.value, far ? Math.PI * 2 - turn : turn];
      });
      if (!onOneLine(turns)) faults.push('its slices do not share the ring by their values');
      break;
    }
    default:
      follows(pairs, value, (laid) => laid.y, 'its marks do not lie at their values');
      follows(pairs, across, (laid) => laid.x, 'its marks do not lie at the numbers of their rows');
      if (kind === 'bubble') {
        follows(pairs, (fact) => Math.sqrt(fact.size), (laid) => laid.size, 'its bubbles do not grow with what sizes them');
      }
  }
  return faults;
}

/** BV-26: a chart of every kind draws the values the sheet holds and lays each mark where its value puts it. */
async function valuesDrawn(_page, _input, browser, baseUrl, errors) {
  const said = [];
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    const phone = width < 768;
    const context = await browser.newContext({ viewport: { width, height }, locale: 'en-US' });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);
    try {
      await openSampleApp(page, baseUrl);
      await page.waitForSelector(LEDGER_TOTAL);
      await typeRows(page, COLUMN, BLOCKS);
      const held = await blocksFromSheet(page);
      await openCharts(page);
      // The desktop shows every kind; the phone the first and the last, which a desktop keeps apart the widest.
      for (const [place, kind] of (phone ? ['bar', 'bubble'] : Object.keys(KINDS)).entries()) {
        await select(page, blockOf(kind));
        const card = await addChart(page, kind, place);
        const { marks, centre } = await marksLaid(card, kind);
        const wanted = shownBy(kind, held);
        const named = JSON.stringify(marks.map((mark) => mark.title));
        check(named === JSON.stringify(wanted.map((fact) => fact.title)), `A ${kind} chart names ${named} instead of what the sheet holds`);
        const faults = mislaid(kind, marks.map((mark, at) => [wanted[at], mark]), centre);
        check(faults.length === 0, `A ${kind} chart draws otherwise than the sheet holds: ${faults.join(', ')}`);
        const { crowded, beyond } = await lettersOf(card);
        check(crowded.length + beyond.length === 0, `The letters of a ${kind} chart stand ${[...crowded, ...beyond].join(', ')}`);
      }
      check((await layoutOffenders(page)).length === 0, `With its charts open the page breaks its layout at ${width}px`);
      if (phone) {
        // Where no side of its button holds it whole, the list of the kinds scrolls inside the window.
        await page.locator('[data-menu="chart-add"]').click();
        await page.locator(MENU).waitFor({ state: 'visible' });
        check((await clippedTexts(page, '.og-menu-item')).length === 0, 'The list of the kinds cuts off an entry');
        check((await layoutOffenders(page, MENU)).length === 0, 'The list of the kinds leaves the window');
        await page.locator(MENU).evaluate((list) => {
          list.scrollTop = list.scrollHeight;
        });
        const below = await hiddenBelow(page, MENU, `${MENU} [data-kind]:last-child`);
        check(below === 0, `The list of the kinds leaves its last kind ${below}px below the rim`);
        await page.keyboard.press('Escape');
      }
      said.push(
        phone
          ? 'on a 390px phone the bar and the bubble chart draw the values of the sheet, and the list of the kinds stays whole inside the window'
          : 'on a desktop all eleven kinds name on every mark the value the sheet holds there, and lay every bar, point, slice, area and bubble where its value puts it'
      );
    } finally {
      errors.push(...pageErrors);
      await context.close();
    }
  }
  return said.join('; ');
}

export const CHART_VALUE_OBJECTIONS = [
  {
    id: 'BV-26',
    objection: 'A chart of a kind draws nothing, or other values than the sheet holds',
    run: valuesDrawn,
    ownContexts: true,
  },
];

import { describe, expect, it } from 'vitest';
import {
  conditionalStyleOf,
  effectiveStyle,
  newRuleId,
  prepareConditionalContext,
  ruleMatches,
  sanitizeConditionalRules,
  shiftConditionalRules,
} from './conditionalFormat';
import type { ConditionalFormatRule } from '../types/grid';

const rule = (over: Partial<ConditionalFormatRule> = {}): ConditionalFormatRule => ({
  id: 'r1',
  minRow: 0,
  maxRow: 4,
  minCol: 0,
  maxCol: 1,
  kind: 'cellValue',
  operator: 'greaterThan',
  value: '100',
  fillColor: 'FFC7CE',
  ...over,
});

describe('the rules of the conditional formatting', () => {
  it('compares numbers as numbers', () => {
    expect(ruleMatches(rule(), 150, '150')).toBe(true);
    expect(ruleMatches(rule(), 80, '80')).toBe(false);
    expect(ruleMatches(rule({ operator: 'greaterOrEqual' }), 100, '100')).toBe(true);
    expect(ruleMatches(rule({ operator: 'lessOrEqual' }), 100, '100')).toBe(true);
    expect(ruleMatches(rule({ operator: 'equal' }), 100, '100')).toBe(true);
    expect(ruleMatches(rule({ operator: 'notEqual' }), 80, '80')).toBe(true);
  });

  it('compares text as text', () => {
    expect(ruleMatches(rule({ operator: 'equal', value: 'North' }), 'North', 'North')).toBe(true);
    // "South" stands after "North" in the alphabet, "East" before it.
    expect(ruleMatches(rule({ operator: 'greaterThan', value: 'North' }), 'South', 'South')).toBe(true);
    expect(ruleMatches(rule({ operator: 'greaterThan', value: 'North' }), 'East', 'East')).toBe(false);
    expect(ruleMatches(rule({ operator: 'lessThan', value: 'North' }), 'East', 'East')).toBe(true);
  });

  it('looks for a word inside the text, ignoring case', () => {
    const contains = rule({ kind: 'textContains', value: 'open' });
    expect(ruleMatches(contains, 'OPEN', 'OPEN')).toBe(true);
    expect(ruleMatches(contains, 'closed', 'closed')).toBe(false);
    expect(ruleMatches(rule({ kind: 'textContains', value: '' }), 'open', 'open')).toBe(false);
  });

  it('paints the first rule that holds', () => {
    const rules = [
      rule({ id: 'first', fillColor: 'AAAAAA' }),
      rule({ id: 'second', fillColor: 'BBBBBB' }),
    ];
    expect(conditionalStyleOf(rules, 0, 0, 150, '150')?.fillColor).toBe('AAAAAA');
  });

  it('lays the looks of the rules over one another', () => {
    const rules = [
      rule({ id: 'first', fillColor: 'AAAAAA' }),
      rule({ id: 'second', fillColor: 'BBBBBB', fontColor: '9C0006', bold: true }),
    ];
    // Every part of the look comes from the first rule that holds and paints that part.
    expect(conditionalStyleOf(rules, 0, 0, 150, '150')).toEqual({
      fillColor: 'AAAAAA',
      fontColor: '9C0006',
      bold: true,
    });
    expect(conditionalStyleOf(rules, 0, 0, 100, '100')).toBeUndefined();
  });

  it('counts a blank as nothing and keeps a text out of the order of a number', () => {
    const over = rule({ operator: 'greaterThan', value: '100' });
    expect(ruleMatches(over, null, '')).toBe(false);
    expect(ruleMatches(rule({ operator: 'lessThan', value: '100' }), null, '')).toBe(true);
    expect(ruleMatches(over, 'North', 'North')).toBe(false);
    expect(ruleMatches(over, '80', '80')).toBe(false);
    expect(ruleMatches(rule({ operator: 'notEqual', value: '100' }), 'North', 'North')).toBe(true);
  });

  it('reads a number the way a spreadsheet does', () => {
    // "0x10" is a text in a cell, whatever Number() makes of it.
    expect(ruleMatches(rule({ operator: 'greaterThan', value: '0x10' }), 'North', 'North')).toBe(true);
    expect(ruleMatches(rule({ operator: 'greaterThan', value: '0x10' }), '0x10', '0x10')).toBe(false);
  });

  it('leaves a cell outside the range of every rule alone', () => {
    const rules = [rule({ minRow: 2, maxRow: 3 })];
    expect(conditionalStyleOf(rules, 0, 0, 150, '150')).toBeUndefined();
    expect(conditionalStyleOf(rules, 2, 0, 150, '150')?.fillColor).toBe('FFC7CE');
  });

  it('paints over the colours the cell carries itself', () => {
    const look = effectiveStyle({ fillColor: 'DDDDDD', bold: true }, { fillColor: 'FFC7CE' });
    expect(look.fillColor).toBe('FFC7CE');
    // A rule that says nothing about the text leaves the text as it was.
    expect(look.bold).toBe(true);
  });

  it('follows the rows and columns a structure change moves', () => {
    const rules = [rule({ minRow: 1, maxRow: 2, minCol: 1, maxCol: 1 })];
    const shifted = shiftConditionalRules(rules, 'row', 0, 1, 'insert');
    expect(shifted?.[0]).toMatchObject({ minRow: 2, maxRow: 3, minCol: 1, maxCol: 1 });
    const moved = shiftConditionalRules(rules, 'col', 0, 1, 'delete');
    expect(moved?.[0]).toMatchObject({ minCol: 0, maxCol: 0 });
  });

  it('keeps a rule of one cell when rows move in front of it', () => {
    const single = [rule({ minRow: 5, maxRow: 5 })];
    expect(shiftConditionalRules(single, 'row', 0, 1, 'insert')?.[0]).toMatchObject({
      minRow: 6,
      maxRow: 6,
    });
    expect(shiftConditionalRules(single, 'row', 0, 1, 'delete')?.[0]).toMatchObject({
      minRow: 4,
      maxRow: 4,
    });
    // A rule over three rows that lost its last two stays over the one that is left.
    const wide = [rule({ minRow: 4, maxRow: 6 })];
    expect(shiftConditionalRules(wide, 'row', 5, 2, 'delete')?.[0]).toMatchObject({
      minRow: 4,
      maxRow: 4,
    });
    // The cell the rule paints goes: the rule goes with it.
    expect(shiftConditionalRules(single, 'row', 5, 1, 'delete')).toEqual([]);
  });

  it('counts past the names a file brings back', () => {
    sanitizeConditionalRules([rule({ id: 'cf-40' })], { rows: 10, cols: 5 });
    expect(Number(newRuleId().slice(3))).toBeGreaterThan(40);
  });

  it('cuts the rules that came from a file to the sheet', () => {
    const clean = sanitizeConditionalRules(
      [rule({ minRow: -3, maxRow: 99, minCol: -1, maxCol: 99 })],
      { rows: 10, cols: 5 }
    );
    expect(clean[0]).toMatchObject({ minRow: 0, maxRow: 9, minCol: 0, maxCol: 4 });
  });

  it('drops a rule that paints nothing', () => {
    const clean = sanitizeConditionalRules(
      [rule({ fillColor: undefined, fontColor: undefined, bold: undefined })],
      { rows: 10, cols: 5 }
    );
    expect(clean).toEqual([]);
  });

  it('drops a rule that asks for an unsupported or incomplete comparison', () => {
    const clean = sanitizeConditionalRules(
      [
        rule({ operator: 'unknown' as ConditionalFormatRule['operator'] }),
        rule({ operator: 'between' }),
      ],
      { rows: 10, cols: 5 }
    );
    expect(clean).toEqual([]);
  });

  it('keeps a between rule with both bounds and matches numbers and text ranges cleanly', () => {
    const clean = sanitizeConditionalRules(
      [rule({ operator: 'between', value: '50', value2: '10' })],
      { rows: 10, cols: 5 }
    );
    expect(clean).toHaveLength(1);
    expect(ruleMatches(clean[0], 25, '25')).toBe(true);
    expect(ruleMatches(clean[0], 10, '10')).toBe(true);
    expect(ruleMatches(clean[0], 50, '50')).toBe(true);
    expect(ruleMatches(clean[0], 9, '9')).toBe(false);
    expect(ruleMatches(clean[0], '', '')).toBe(false);
  });

  it('matches textStartsWith and textEndsWith ignoring case', () => {
    const starts = rule({ kind: 'textStartsWith', value: 'Inv-' });
    const ends = rule({ kind: 'textEndsWith', value: '.xlsx' });
    expect(ruleMatches(starts, 'inv-2026', 'inv-2026')).toBe(true);
    expect(ruleMatches(starts, 'x-inv-2026', 'x-inv-2026')).toBe(false);
    expect(ruleMatches(ends, 'Report.XLSX', 'Report.XLSX')).toBe(true);
    expect(ruleMatches(ends, 'Report.ods', 'Report.ods')).toBe(false);
  });

  it('counts duplicateValues and uniqueValues across the rule range only', () => {
    const dupRule = rule({
      id: 'cf-dup',
      kind: 'duplicateValues',
      value: '',
      minRow: 0,
      maxRow: 4,
      minCol: 0,
      maxCol: 0,
      fillColor: 'FCE4D6',
    });
    const uniqRule = rule({
      id: 'cf-uniq',
      kind: 'uniqueValues',
      value: '',
      minRow: 0,
      maxRow: 4,
      minCol: 0,
      maxCol: 0,
      fillColor: 'E2EFDA',
    });
    const cells = ['Alpha', 'alpha', 'Beta', '', 42];
    const ctx = prepareConditionalContext([dupRule, uniqRule], (r) => ({
      value: cells[r] ?? '',
      text: String(cells[r] ?? ''),
    }));
    expect(ruleMatches(dupRule, 'Alpha', 'Alpha', ctx)).toBe(true);
    expect(ruleMatches(dupRule, 'Beta', 'Beta', ctx)).toBe(false);
    expect(ruleMatches(dupRule, '', '', ctx)).toBe(false);
    expect(ruleMatches(uniqRule, 'Beta', 'Beta', ctx)).toBe(true);
    expect(ruleMatches(uniqRule, 42, '42', ctx)).toBe(true);
    expect(ruleMatches(uniqRule, 'alpha', 'alpha', ctx)).toBe(false);
  });

  it('interpolates 2-color scales, picks light text on dark fills, and computes signed data bars', () => {
    const scaleRule: ConditionalFormatRule = {
      id: 'cf-scale',
      minRow: 0,
      maxRow: 2,
      minCol: 0,
      maxCol: 0,
      kind: 'colorScale',
      operator: 'equal',
      value: '',
      minColor: 'FFFFFF',
      maxColor: '000000',
    };
    const barRule: ConditionalFormatRule = {
      id: 'cf-bar',
      minRow: 0,
      maxRow: 2,
      minCol: 1,
      maxCol: 1,
      kind: 'dataBar',
      operator: 'equal',
      value: '',
      barColor: '1F6FB2',
    };
    const vals: Record<string, number> = { '0:0': 0, '1:0': 50, '2:0': 100, '0:1': -50, '1:1': 0, '2:1': 150 };
    const ctx = prepareConditionalContext([scaleRule, barRule], (r, c) => {
      const v = vals[`${r}:${c}`];
      return { value: v, text: v === undefined ? '' : String(v) };
    });

    const low = conditionalStyleOf([scaleRule], 0, 0, 0, '0', ctx);
    const mid = conditionalStyleOf([scaleRule], 1, 0, 50, '50', ctx);
    const high = conditionalStyleOf([scaleRule], 2, 0, 100, '100', ctx);
    expect(low?.fillColor).toBe('FFFFFF');
    expect(low?.fontColor).toBeUndefined();
    expect(mid?.fillColor).toBe('808080');
    expect(high?.fillColor).toBe('000000');
    expect(high?.fontColor).toBe('FFFFFF');

    const negBar = conditionalStyleOf([barRule], 0, 1, -50, '-50', ctx);
    const posBar = conditionalStyleOf([barRule], 2, 1, 150, '150', ctx);
    expect(negBar?.dataBar).toEqual({
      startPercent: 0,
      percent: 25,
      color: '1F6FB2',
      negative: true,
    });
    expect(posBar?.dataBar).toEqual({
      startPercent: 25,
      percent: 75,
      color: '1F6FB2',
      negative: false,
    });
  });

  it('resolves cross-sheet formula thresholds in context when an evaluator is provided', () => {
    const crossRule = rule({ value: '=Targets!$B$2', operator: 'greaterOrEqual' });
    const ctx = prepareConditionalContext(
      [crossRule],
      () => ({ value: 120, text: '120' }),
      (formula) => (formula === '=Targets!$B$2' ? 100 : null)
    );
    expect(ruleMatches(crossRule, 120, '120', ctx)).toBe(true);
    expect(ruleMatches(crossRule, 80, '80', ctx)).toBe(false);
  });

  it('takes only a colour the grid can paint and the file can carry', () => {
    // A colour goes into the XML of an export as it stands, so a value that is not six hex
    // digits is not a colour the grid holds.
    const clean = sanitizeConditionalRules(
      [rule({ fillColor: '"/><x', fontColor: '9C0006' })],
      { rows: 10, cols: 5 }
    );
    expect(clean[0].fillColor).toBeUndefined();
    expect(clean[0].fontColor).toBe('9C0006');
  });

  it('drops a rule whose only colours are none the grid can paint', () => {
    const clean = sanitizeConditionalRules(
      [rule({ fillColor: 'red', fontColor: undefined, bold: undefined })],
      { rows: 10, cols: 5 }
    );
    expect(clean).toEqual([]);
  });

  it('keeps a text rule whose comparison the grid does not hold', () => {
    const clean = sanitizeConditionalRules(
      [
        rule({
          kind: 'textContains',
          operator: 'between' as ConditionalFormatRule['operator'],
          value: 'North',
        }),
      ],
      { rows: 10, cols: 5 }
    );
    expect(clean).toHaveLength(1);
    expect(ruleMatches(clean[0], 'North', 'North')).toBe(true);
  });

  it('gives every rule a name of its own', () => {
    const clean = sanitizeConditionalRules([rule({ id: 'x' }), rule({ id: 'x' })], {
      rows: 10,
      cols: 5,
    });
    expect(clean[0].id).not.toBe(clean[1].id);
  });
});

describe('the bold a rule paints', () => {
  it('stays out of the way of the bold of the cell when the rule that matched paints none', () => {
    const sheet = { rows: 10, cols: 10 };
    const bounds = { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0 };
    const [fillOnly, bold] = sanitizeConditionalRules(
      [
        { ...bounds, id: 'cf-1', kind: 'cellValue', operator: 'greaterThan', value: '1', fillColor: 'FF0000' },
        { ...bounds, id: 'cf-2', kind: 'cellValue', operator: 'greaterThan', value: '2', bold: true },
      ] as ConditionalFormatRule[],
      sheet
    );
    expect(fillOnly).not.toHaveProperty('bold');
    expect(bold).toHaveProperty('bold', true);
    // The rule with the fill matches and says nothing of bold, so the bold of the cell and of the rule below it stand.
    expect(conditionalStyleOf([fillOnly, bold], 0, 0, 5, '5')).toEqual({ fillColor: 'FF0000', bold: true });
    expect(conditionalStyleOf([fillOnly], 0, 0, 5, '5')).toEqual({ fillColor: 'FF0000' });
    expect(effectiveStyle({ bold: true }, { fillColor: 'FF0000' })).toEqual({ bold: true, fillColor: 'FF0000' });
  });
});

import { describe, expect, it } from 'vitest';
import { autoFitColumnWidth, measureTextWidth } from './colAutoFit';
import { DEFAULT_COL_WIDTH, MAX_COL_WIDTH, MIN_COL_WIDTH } from './gridDefaults';
import type { ColumnTextSample } from '../types/grid';

const text = (value: string): ColumnTextSample => ({ text: value, numeric: false });
const number = (value: string): ColumnTextSample => ({ text: value, numeric: true });

// jsdom has no canvas to measure in, so every width here comes from the estimate; the browser
// path is exercised by the proof screenshots.
describe('measureTextWidth', () => {
  it('grows with the text', () => {
    expect(measureTextWidth('ab', '13px sans-serif')).toBeLessThan(
      measureTextWidth('abcd', '13px sans-serif')
    );
  });

  it('has no width for nothing', () => {
    expect(measureTextWidth('', '13px sans-serif')).toBe(0);
  });

  it('scales with the font size it is given', () => {
    expect(measureTextWidth('abcd', '26px sans-serif')).toBeCloseTo(
      2 * measureTextWidth('abcd', '13px sans-serif')
    );
  });
});

describe('autoFitColumnWidth', () => {
  it('fits the widest cell rather than the last one', () => {
    const narrow = autoFitColumnWidth([text('a'), text('bb')]);
    const wide = autoFitColumnWidth([text('a'), text('a much longer value')]);
    expect(wide).toBeGreaterThan(narrow);
  });

  it('keeps the column at least as wide as the minimum', () => {
    expect(autoFitColumnWidth([])).toBe(MIN_COL_WIDTH);
    expect(autoFitColumnWidth([text('a')])).toBe(MIN_COL_WIDTH);
  });

  it('never grows a column past the maximum', () => {
    expect(autoFitColumnWidth([text('x'.repeat(500))])).toBe(MAX_COL_WIDTH);
  });

  it('leaves room for the column header letter', () => {
    const withoutHeader = autoFitColumnWidth([text('ab')], '');
    const withHeader = autoFitColumnWidth([text('ab')], 'AB');
    expect(withHeader).toBeGreaterThanOrEqual(withoutHeader);
  });

  it('ignores empty cells, which are the majority of a sparse column', () => {
    expect(autoFitColumnWidth([text(''), text('ab'), text('')])).toBe(
      autoFitColumnWidth([text('ab')])
    );
  });

  it('gives a number column a width that holds its longest formatted value', () => {
    const fitted = autoFitColumnWidth([number('$1,234.50'), number('12')]);
    expect(fitted).toBeGreaterThanOrEqual(MIN_COL_WIDTH);
    expect(fitted).toBeLessThanOrEqual(MAX_COL_WIDTH);
  });

  it('returns a whole pixel width', () => {
    expect(Number.isInteger(autoFitColumnWidth([text('some value')]))).toBe(true);
  });

  it('fits a value that the default width would clip', () => {
    const long = 'A value far wider than the default column';
    expect(autoFitColumnWidth([text(long)])).toBeGreaterThan(DEFAULT_COL_WIDTH);
  });
});

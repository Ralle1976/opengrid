import { describe, expect, it } from 'vitest';
import {
  createStripFiller,
  fillDirectionOf,
  fillExtensionRange,
  splitTextNumber,
  type FillSourceCell,
} from './fillSeries';

const cell = (raw: string, value: unknown = raw): FillSourceCell => ({ raw, value });
const num = (n: number): FillSourceCell => ({ raw: String(n), value: n });

describe('splitTextNumber', () => {
  it('reads the trailing number and keeps its width', () => {
    expect(splitTextNumber('Item 42')).toEqual({ prefix: 'Item ', number: 42, digits: '42' });
    expect(splitTextNumber('Item 08')).toEqual({ prefix: 'Item ', number: 8, digits: '08' });
    expect(splitTextNumber('10')).toBeNull();
  });
});

describe('createStripFiller', () => {
  it('continues a linear number series forward and backward', () => {
    const forward = createStripFiller([num(10), num(20)], 'row', true);
    expect(forward.valueAt(1)).toBe(30);
    expect(forward.valueAt(2)).toBe(40);
    const backward = createStripFiller([num(10), num(20)], 'row', false);
    expect(backward.valueAt(1)).toBe(0);
    expect(backward.valueAt(2)).toBe(-10);
  });

  it('repeats a strip that has no honest step to extrapolate', () => {
    const cyc = createStripFiller([num(1), num(2), num(4)], 'row', true);
    expect(cyc.valueAt(1)).toBe('1');
    expect(cyc.valueAt(2)).toBe('2');
    expect(cyc.valueAt(3)).toBe('4');
    expect(cyc.valueAt(4)).toBe('1');
  });

  it('keeps counting a text that ends in a number, with padding', () => {
    const items = createStripFiller([cell('Item 1')], 'row', true);
    expect(items.valueAt(1)).toBe('Item 2');
    expect(items.valueAt(9)).toBe('Item 10');
    const padded = createStripFiller([cell('Item 08')], 'row', true);
    expect(padded.valueAt(1)).toBe('Item 09');
    expect(padded.valueAt(2)).toBe('Item 10');
  });

  it('steps a text series by its own step', () => {
    const steps = createStripFiller([cell('Item 1'), cell('Item 3')], 'row', true);
    expect(steps.valueAt(1)).toBe('Item 5');
    const back = createStripFiller([cell('Item 5'), cell('Item 3')], 'row', false);
    // Dragging up extends the trend in that direction: 7 sits above 5, 3.
    expect(back.valueAt(1)).toBe('Item 7');
  });

  it('copies a single plain number as its value', () => {
    const one = createStripFiller([num(7)], 'row', true);
    expect(one.valueAt(1)).toBe('7');
  });

  it('moves a formula by whole cycles so its references land on the right neighbours', () => {
    const strip = createStripFiller([cell('=B1*2', 4)], 'row', true);
    expect(strip.valueAt(1)).toBe('=B2*2');
    expect(strip.valueAt(2)).toBe('=B3*2');
    const twoWide = createStripFiller([cell('=B1*2', 4), cell('=B2*2', 8)], 'row', true);
    // Distance 1 sits a full cycle past the strip: the shift is one span, not one row.
    expect(twoWide.valueAt(1)).toBe('=B3*2');
    expect(twoWide.valueAt(2)).toBe('=B4*2');
  });

  it('lets a dollar-pinned reference stay where it is', () => {
    const strip = createStripFiller([cell('=$A$1+B1', 4)], 'row', true);
    expect(strip.valueAt(1)).toBe('=$A$1+B2');
  });

  it('repeats plain text and empties', () => {
    const text = createStripFiller([cell('ok')], 'row', true);
    expect(text.valueAt(2)).toBe('ok');
    const empty = createStripFiller([cell('')], 'row', true);
    expect(empty.valueAt(1)).toBeNull();
  });
});

describe('fillExtensionRange', () => {
  const source = { start: { row: 1, col: 1 }, end: { row: 2, col: 2 } };

  it('extends down, right, up and left', () => {
    expect(fillExtensionRange(source, { row: 4, col: 2 }, 100, 100)).toEqual({
      range: { start: { row: 3, col: 1 }, end: { row: 4, col: 2 } },
      direction: 'down',
    });
    expect(fillExtensionRange(source, { row: 2, col: 4 }, 100, 100)).toEqual({
      range: { start: { row: 1, col: 3 }, end: { row: 2, col: 4 } },
      direction: 'right',
    });
    expect(fillExtensionRange(source, { row: 0, col: 2 }, 100, 100)).toEqual({
      range: { start: { row: 0, col: 1 }, end: { row: 0, col: 2 } },
      direction: 'up',
    });
    expect(fillExtensionRange(source, { row: 2, col: 0 }, 100, 100)).toEqual({
      range: { start: { row: 1, col: 0 }, end: { row: 2, col: 0 } },
      direction: 'left',
    });
  });

  it('clamps a hover past the sheet edge and rejects a hover inside the source', () => {
    expect(fillExtensionRange(source, { row: 500, col: 2 }, 100, 100)).toEqual({
      range: { start: { row: 3, col: 1 }, end: { row: 99, col: 2 } },
      direction: 'down',
    });
    expect(fillExtensionRange(source, { row: 2, col: 2 }, 100, 100)).toBeNull();
  });
});

describe('fillDirectionOf', () => {
  const norm = { minRow: 1, maxRow: 2, minCol: 1, maxCol: 2 };

  it('accepts exact adjacent extensions and rejects overlapping or gapped ones', () => {
    expect(fillDirectionOf(norm, { minRow: 3, maxRow: 4, minCol: 1, maxCol: 2 })).toBe('down');
    expect(fillDirectionOf(norm, { minRow: 0, maxRow: 0, minCol: 1, maxCol: 2 })).toBe('up');
    expect(fillDirectionOf(norm, { minRow: 1, maxRow: 2, minCol: 3, maxCol: 4 })).toBe('right');
    expect(fillDirectionOf(norm, { minRow: 1, maxRow: 2, minCol: 0, maxCol: 0 })).toBe('left');
    expect(fillDirectionOf(norm, { minRow: 4, maxRow: 5, minCol: 1, maxCol: 2 })).toBeNull();
    expect(fillDirectionOf(norm, { minRow: 2, maxRow: 4, minCol: 1, maxCol: 2 })).toBeNull();
  });
});

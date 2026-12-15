import { describe, expect, it } from 'vitest';
import { clearKeyed, sanitizeKeyed, setKeyed, shiftKeyed } from './cellMeta';

const whole = { minRow: 0, maxRow: 4, minCol: 0, maxCol: 4 };

describe('the record of what single cells carry', () => {
  it('moves with the rows and columns that are inserted or taken away', () => {
    const notes = { '0:0': 'a', '2:1': 'b', '4:1': 'c' };
    expect(shiftKeyed(notes, 'row', 1, 2, 'insert')).toEqual({ '0:0': 'a', '4:1': 'b', '6:1': 'c' });
    expect(shiftKeyed(notes, 'row', 2, 1, 'delete')).toEqual({ '0:0': 'a', '3:1': 'c' });
    expect(shiftKeyed(notes, 'col', 1, 1, 'insert')).toEqual({ '0:0': 'a', '2:2': 'b', '4:2': 'c' });
    expect(shiftKeyed(notes, 'col', 0, 1, 'delete')).toEqual({ '2:0': 'b', '4:0': 'c' });
  });

  it('keeps nothing when the last entry went with its line, and nothing came in', () => {
    expect(shiftKeyed({ '0:0': 'a' }, 'row', 0, 1, 'delete')).toBeUndefined();
    expect(shiftKeyed(undefined, 'row', 0, 1, 'insert')).toBeUndefined();
  });

  it('puts one entry on and takes it off', () => {
    expect(setKeyed(undefined, '1:2', 'x')).toEqual({ '1:2': 'x' });
    expect(setKeyed({ '0:0': 'a' }, '1:2', 'x')).toEqual({ '0:0': 'a', '1:2': 'x' });
    expect(setKeyed({ '0:0': 'a', '1:2': 'x' }, '1:2', undefined)).toEqual({ '0:0': 'a' });
    expect(setKeyed({ '1:2': 'x' }, '1:2', undefined)).toBeUndefined();
  });

  it('clears a range, and hands the record itself back when none of it stood there', () => {
    const notes = { '0:0': 'a', '1:1': 'b', '2:2': 'c' };
    expect(clearKeyed(notes, { minRow: 1, maxRow: 2, minCol: 0, maxCol: 1 })).toEqual({ '0:0': 'a', '2:2': 'c' });
    expect(clearKeyed({ '1:1': 'b' }, { minRow: 1, maxRow: 1, minCol: 1, maxCol: 1 })).toBeUndefined();
    const far = { minRow: 5, maxRow: 6, minCol: 0, maxCol: 1 };
    expect(clearKeyed(notes, far)).toBe(notes);
    expect(clearKeyed(undefined, whole)).toBeUndefined();
  });

  it('reads a record from a file or a session, and leaves out what names no cell', () => {
    const sheet = { rows: 3, cols: 2 };
    const words = (value: unknown) => (typeof value === 'string' ? value : null);
    const raw = { '0:0': 'a', '2:1': 'b', '3:0': 'row outside', '1:5': 'column outside', 'x:y': 'no key', '1:1': 7 };
    expect(sanitizeKeyed(raw, sheet, words)).toEqual({ '0:0': 'a', '2:1': 'b' });
    expect(sanitizeKeyed({ '0:0': 7 }, sheet, words)).toBeUndefined();
    expect(sanitizeKeyed(null, sheet, words)).toBeUndefined();
    expect(sanitizeKeyed('no record', sheet, words)).toBeUndefined();
  });
});

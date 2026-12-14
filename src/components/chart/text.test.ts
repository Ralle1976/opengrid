// The letters of a chart: numbers as the language of the chart writes them, and names cut
// short where their room ends.

import { describe, expect, it } from 'vitest';
import { compactNumber, roomFor, shorten, tickText, textWidth, valueText } from './text';

describe('the numbers of a chart', () => {
  it('writes a tick with as many decimals as the step of its axis has', () => {
    expect(tickText(0.5, 0.25, 'en-US')).toBe('0.50');
    expect(tickText(0.5, 0.25, 'de-DE')).toBe('0,50');
    expect(tickText(1500, 500, 'en-US')).toBe('1,500');
    expect(tickText(1.5e-7, 5e-8, 'en-US')).toBe('0.00000015');
  });

  it('writes a large tick short', () => {
    expect(tickText(20000, 5000, 'en-US')).toBe('20K');
    expect(tickText(1500000, 500000, 'en-US')).toBe('1.5M');
    expect(tickText(9999, 3333, 'en-US')).toBe('9,999');
  });

  it('writes a value next to a point with at most two decimals, or short', () => {
    expect(valueText(10, 'en-US')).toBe('10');
    expect(valueText(2.5, 'en-US')).toBe('2.5');
    expect(valueText(-3.456, 'en-US')).toBe('-3.46');
    expect(valueText(1234.567, 'de-DE')).toBe('1.234,57');
    expect(valueText(12000, 'en-US')).toBe('12K');
    expect(valueText(Number.NaN, 'en-US')).toBe('0');
  });

  it('cuts a name where its room ends and says so within that room', () => {
    expect(shorten('Quarter', 7)).toBe('Quarter');
    expect(shorten('Quarterly report', 7)).toBe('Quarte…');
    expect(shorten('Long name', 1)).toBe('L…');
  });

  it('counts the room a text takes in letters', () => {
    expect(textWidth('250K')).toBeCloseTo(20.88, 2);
    expect(roomFor(20.88)).toBe(4);
    expect(roomFor(10, 8)).toBe(2);
    expect(compactNumber(12345, 'en-US')).toBe('12.3K');
  });
});

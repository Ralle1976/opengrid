import { describe, expect, it } from 'vitest';
import { utils, type WorkSheet } from 'xlsx';
import { detectTextLocale, parseTextLocaleValue } from './textLocale';

describe('the numbers of a text file in the language of the file', () => {
  it('reads one group of thousands as a group only where the file is German throughout (#64)', () => {
    const german = { preferDeNumbers: true, hasEnNumbers: false };
    const english = { preferDeNumbers: false, hasEnNumbers: true };
    const silent = { preferDeNumbers: false, hasEnNumbers: false };
    expect(parseTextLocaleValue('10.000', german)).toEqual({ value: 10000 });
    expect(parseTextLocaleValue('-12.345', german)).toEqual({ value: -12345 });
    expect(parseTextLocaleValue('10.000', english)).toBeNull();
    expect(parseTextLocaleValue('10.000', silent)).toBeNull();
    // Below a thousand there is no group: the reading of the library stands.
    expect(parseTextLocaleValue('0.500', german)).toBeNull();
    // Two groups need no signal from the rest of the file, only the absence of an English number.
    expect(parseTextLocaleValue('1.234.567', silent)).toEqual({ value: 1234567 });
    expect(parseTextLocaleValue('1.234.567', english)).toBeNull();
  });
});

describe('the language a text file gives by its numbers', () => {
  const silent = { preferDeNumbers: false, hasEnNumbers: false };
  const german = { preferDeNumbers: true, hasEnNumbers: false };
  const english = { preferDeNumbers: false, hasEnNumbers: true };
  // A row of a text file as the library hands it over: every field its text.
  const row = (cells: string[]): WorkSheet => utils.aoa_to_sheet([cells]);

  it('lets a percentage without a decimal separator decide nothing, for both languages write it alike (#72)', () => {
    expect(detectTextLocale(row(['19%']))).toEqual(silent);
    expect(detectTextLocale(row(['100%', '-3%']))).toEqual(silent);
    // What can mean only the one still decides: a date, and a dot or a comma in a percentage.
    expect(detectTextLocale(row(['01.05.2026', '10.000', '19%']))).toEqual(german);
    expect(detectTextLocale(row(['19.5%']))).toEqual(english);
    expect(detectTextLocale(row(['19,5%']))).toEqual(german);
  });

  it('lets a comma that may close a group of three decide nothing in a percentage, as in a number', () => {
    expect(detectTextLocale(row(['1,234%']))).toEqual(silent);
    expect(detectTextLocale(row(['1,234']))).toEqual(silent);
    expect(detectTextLocale(row(['12,34%']))).toEqual(german);
    expect(detectTextLocale(row(['1.234,5%']))).toEqual(german);
  });

  it('lets a dot that may close a group of three decide nothing in a percentage, as in a number (#79)', () => {
    expect(detectTextLocale(row(['1.234%']))).toEqual(silent);
    expect(detectTextLocale(row(['12.345%']))).toEqual(silent);
    expect(detectTextLocale(row(['01.05.2026', '10.000', '1.234%']))).toEqual(german);
    expect(detectTextLocale(row(['12.34%']))).toEqual(english);
    expect(detectTextLocale(row(['1,234.5%']))).toEqual(english);
    expect(detectTextLocale(row(['1.234.567%']))).toEqual(german);

    expect(parseTextLocaleValue('1.234%', german)).toEqual({ value: 12.34, numFmt: 'percent' });
    expect(parseTextLocaleValue('-12.345%', german)).toEqual({ value: -123.45, numFmt: 'percent' });
    expect(parseTextLocaleValue('1.234%', english)).toBeNull();
    expect(parseTextLocaleValue('1.234%', silent)).toBeNull();
    expect(parseTextLocaleValue('0.500%', german)).toBeNull();
    expect(parseTextLocaleValue('1.234.567%', silent)).toEqual({ value: 12345.67, numFmt: 'percent' });
  });

  it('recognises leading-zero and 4+-digit English percentages with 3 decimals (#79)', () => {
    expect(detectTextLocale(row(['0.875%']))).toEqual(english);
    expect(detectTextLocale(row(['-0.875%']))).toEqual(english);
    expect(detectTextLocale(row(['1234.567%']))).toEqual(english);

    const mixed = detectTextLocale(row(['01.05.2026', '0.875%', '1.125%']));
    expect(mixed).toEqual(english);
    expect(parseTextLocaleValue('0.875%', mixed)).toBeNull();
    expect(parseTextLocaleValue('1.125%', mixed)).toBeNull();
  });

  it('strips trailing percent in linear time on long whitespace strings (AT-16)', () => {
    const paddedText = `a${' '.repeat(50_000)}b`;
    const paddedPct = `a${' '.repeat(50_000)}%`;
    const t0 = performance.now();
    expect(detectTextLocale(row([paddedText, paddedPct]))).toEqual(silent);
    expect(parseTextLocaleValue(paddedText, german)).toBeNull();
    expect(parseTextLocaleValue(paddedPct, german)).toBeNull();
    expect(performance.now() - t0).toBeLessThan(200);
  });
});

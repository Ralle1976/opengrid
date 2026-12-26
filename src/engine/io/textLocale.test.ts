import { describe, expect, it } from 'vitest';
import { parseTextLocaleValue } from './textLocale';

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

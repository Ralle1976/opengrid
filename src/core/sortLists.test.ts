import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  builtInLists,
  discardOwnLists,
  listLabel,
  parseList,
  readOwnLists,
  storeOwnLists,
} from './sortLists';

describe('the lists a sort can go by', () => {
  beforeEach(() => {
    window.localStorage.clear();
    // A list the browser did not keep lasts as long as the page; a test starts without one.
    discardOwnLists();
    // A list can be taken from the cells of a sheet, so keeping one in the browser
    // needs the user's go-ahead. The tests here check the lists themselves.
    window.localStorage.setItem('opengrid:keepLocalCopy', '1');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('brings the four lists of the reference spreadsheet, in the language of the interface', () => {
    const en = builtInLists('en');
    expect(en.map((list) => list.length)).toEqual([12, 12, 7, 7]);
    expect(en[0][0]).toBe('Jan');
    expect(en[3][0]).toBe('Sunday');
    const de = builtInLists('de');
    expect(de[0][2]).toBe('Mär');
    expect(de[1][11]).toBe('Dezember');
    expect(de[2]).toEqual(['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']);
    expect(de[3][2]).toBe('Dienstag');
  });

  it('reads the entries from the lines of a text, and drops the empty and the doubled ones', () => {
    expect(parseList('  Low \n\nMid\r\nHIGH\nlow ')).toEqual(['Low', 'Mid', 'HIGH']);
    expect(parseList('')).toEqual([]);
  });

  it('names a list by its first entries', () => {
    expect(listLabel(['Low', 'Mid', 'High'])).toBe('Low, Mid, High');
    expect(listLabel(['Jan', 'Feb', 'Mar', 'Apr'])).toBe('Jan, Feb, Mar, …');
  });

  it('keeps the lists of the user in the storage of the browser, and reads them back', () => {
    expect(readOwnLists()).toEqual([]);
    storeOwnLists([
      ['Low', 'Mid', 'High'],
      ['To do', 'Doing', 'Done'],
    ]);
    expect(readOwnLists()).toEqual([
      ['Low', 'Mid', 'High'],
      ['To do', 'Doing', 'Done'],
    ]);
  });

  it('takes what the storage holds in another shape as no list', () => {
    window.localStorage.setItem('opengrid:sortLists', '{"not":"a list"}');
    expect(readOwnLists()).toEqual([]);
    window.localStorage.setItem('opengrid:sortLists', '[["Low", 5], ["To do", "Done"]]');
    expect(readOwnLists()).toEqual([['To do', 'Done']]);
    window.localStorage.setItem('opengrid:sortLists', 'not json');
    expect(readOwnLists()).toEqual([]);
  });

  it('takes no list with an entry that is empty or longer than the dialog accepts', () => {
    window.localStorage.setItem('opengrid:sortLists', JSON.stringify([['Low', '', 'High'], ['x'.repeat(256)]]));
    expect(readOwnLists()).toEqual([]);
    // An entry that is a number among text is no entry of a list either.
    window.localStorage.setItem('opengrid:sortLists', JSON.stringify([['Low', 3, 'High'], ['1st', '2nd']]));
    expect(readOwnLists()).toEqual([['1st', '2nd']]);
  });

  it('keeps no list in the browser while the go-ahead for keeping is off', () => {
    window.localStorage.removeItem('opengrid:keepLocalCopy');
    window.localStorage.setItem('opengrid:sortLists', JSON.stringify([['Low', 'Mid', 'High']]));

    // A list taken from the cells holds their values: none of it is read or written.
    expect(readOwnLists()).toEqual([]);
    expect(storeOwnLists([['To do', 'Done']])).toBe(false);
    expect(window.localStorage.getItem('opengrid:sortLists')).not.toContain('To do');
  });

  it('holds the lists of the user for this page while the go-ahead for keeping is off', () => {
    window.localStorage.removeItem('opengrid:keepLocalCopy');
    expect(storeOwnLists([['Low', 'High'], ['To do', 'Done']])).toBe(false);
    // The page offers them, and the browser holds nothing of them.
    expect(readOwnLists()).toEqual([['Low', 'High'], ['To do', 'Done']]);
    expect(window.localStorage.getItem('opengrid:sortLists')).toBeNull();
    // What the page hands out is a copy: a change to it does not reach the lists.
    readOwnLists()[0].push('Changed');
    expect(readOwnLists()).toEqual([['Low', 'High'], ['To do', 'Done']]);
    // A list the user deleted is gone from the page as well.
    expect(storeOwnLists([['To do', 'Done']])).toBe(false);
    expect(readOwnLists()).toEqual([['To do', 'Done']]);
    // Thrown away with the copy of the workbook, the page lets go of them too.
    discardOwnLists();
    expect(readOwnLists()).toEqual([]);
  });

  it('offers the lists the page made when the browser refused them, not the ones it held before', () => {
    window.localStorage.setItem('opengrid:sortLists', JSON.stringify([['Old', 'List']]));
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The storage is full.', 'QuotaExceededError');
    });
    expect(storeOwnLists([['Low', 'High']])).toBe(false);
    // The storage still holds what it held, and is not read over the lists the user made.
    expect(JSON.parse(window.localStorage.getItem('opengrid:sortLists') ?? 'null')).toEqual([['Old', 'List']]);
    expect(readOwnLists()).toEqual([['Low', 'High']]);

    // A write the browser takes hands the lists to the storage again, as for every page of the origin.
    vi.restoreAllMocks();
    expect(storeOwnLists([['Low', 'High']])).toBe(true);
    window.localStorage.setItem('opengrid:sortLists', JSON.stringify([['From', 'Another Tab']]));
    expect(readOwnLists()).toEqual([['From', 'Another Tab']]);
  });

  it('removes the lists of the user from the browser, whatever the go-ahead for keeping is', () => {
    window.localStorage.setItem('opengrid:sortLists', JSON.stringify([['Low', 'Mid', 'High']]));
    discardOwnLists();
    expect(window.localStorage.getItem('opengrid:sortLists')).toBeNull();

    // What an earlier version left behind with the go-ahead off goes the same way.
    window.localStorage.removeItem('opengrid:keepLocalCopy');
    window.localStorage.setItem('opengrid:sortLists', JSON.stringify([['Payroll Alpha', 'Payroll Beta']]));
    discardOwnLists();
    expect(window.localStorage.getItem('opengrid:sortLists')).toBeNull();
    // Nothing of the list comes back on a read.
    expect(readOwnLists()).toEqual([]);
  });
});

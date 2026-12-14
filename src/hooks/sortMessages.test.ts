import { describe, expect, it } from 'vitest';
import { SortProblem, SortRefusal, type SortRequest, type SortSummary } from '../engine/sort';
import type { CellRange } from '../types/grid';
import { sortDoneMessage, sortRefusalText } from './sortMessages';

/** The key of every sentence, and what was put into it; the two words of the order as words. */
const words: Record<string, string> = { 'sort.direction.asc': 'ascending', 'sort.direction.desc': 'descending' };
const t = (key: string, vars?: Record<string, string | number>): string =>
  key in words ? words[key] : vars ? `${key} ${JSON.stringify(vars)}` : key;
/** What the stub makes of "column F" and "row 3", as they stand quoted inside a sentence's values. */
const columnB = 'sort.columnLetter {\\"name\\":\\"B\\"}';
const row3 = 'sort.rowNumber {\\"name\\":\\"3\\"}';
const byList = 'sort.byList {\\"list\\":\\"Low, Mid, High\\"}';

const range: CellRange = { start: { row: 1, col: 0 }, end: { row: 6, col: 5 } };
const byStatus: SortRequest = {
  range,
  keys: [{ by: 5, direction: 'asc' }],
  hasHeader: true,
};
const summary = (over: Partial<SortSummary>): SortSummary => ({
  sortedLines: 5,
  movedLines: 4,
  headerLines: 1,
  movedFormulas: 0,
  changedReads: 0,
  footerLines: 0,
  ...over,
});

describe('the sentence after a sort', () => {
  it('names the column by its header, and by its letter where there is none', () => {
    const withHeader = sortDoneMessage(summary({}), byStatus, () => ' Status ', t);
    expect(withHeader).toBe(
      'sort.done {"n":5,"lines":"sort.word.rows","key":"Status","direction":"ascending"}' +
        'sort.doneHeader {"header":"sort.word.headerRow"}'
    );

    // No row of headers above the range: the column goes by its letter.
    const byLetter = sortDoneMessage(summary({ headerLines: 0 }), { ...byStatus, hasHeader: false }, () => '', t);
    expect(byLetter).toBe(
      'sort.done {"n":5,"lines":"sort.word.rows","key":"sort.columnLetter {\\"name\\":\\"F\\"}","direction":"ascending"}'
    );
  });

  it('counts the lines that stayed where they were, one by one and many at once', () => {
    const many = sortDoneMessage(
      summary({ headerLines: 2, footerLines: 1, changedReads: 2 }),
      { ...byStatus, keys: [{ by: 5, direction: 'desc' }] },
      () => '',
      t
    );
    expect(many).toBe(
      'sort.done {"n":5,"lines":"sort.word.rows","key":"sort.columnLetter {\\"name\\":\\"F\\"}","direction":"descending"}' +
        'sort.doneHeaderMany {"n":2,"lines":"sort.word.rows","place":"sort.word.atTheTop"}' +
        'sort.doneFooterOne {"total":"sort.word.belowData"}' +
        'sort.doneOtherLines {"n":2,"lines":"sort.word.rows"}'
    );
    const one = sortDoneMessage(summary({ footerLines: 2, changedReads: 1 }), byStatus, () => 'Status', t);
    expect(one).toBe(
      'sort.done {"n":5,"lines":"sort.word.rows","key":"Status","direction":"ascending"}' +
        'sort.doneHeader {"header":"sort.word.headerRow"}' +
        'sort.doneFooter {"n":2,"lines":"sort.word.rows","place":"sort.word.below"}' +
        'sort.doneOtherLinesOne {"lines":"sort.word.rows"}'
    );
  });

  it('says only that nothing was changed when the lines were already in order', () => {
    const unchanged = sortDoneMessage(summary({ movedLines: 0, changedReads: 3 }), byStatus, () => 'Status', t);
    expect(unchanged).toBe(
      'sort.unchanged {"n":5,"lines":"sort.word.rows","key":"Status","direction":"ascending"}'
    );
  });

  it('speaks of columns, and of a row, when the sort runs from left to right', () => {
    const read: [number, number][] = [];
    const across: SortRequest = {
      range,
      keys: [{ by: 2, direction: 'asc' }],
      hasHeader: true,
      orientation: 'leftToRight',
    };
    const text = sortDoneMessage(summary({ footerLines: 2, changedReads: 1 }), across, (row, col) => {
      read.push([row, col]);
      return 'Status';
    }, t);
    // The name of the row is read where the header column crosses it: row 2, the first column.
    expect(read).toEqual([[2, 0]]);
    expect(text).toBe(
      'sort.done {"n":5,"lines":"sort.word.columns","key":"Status","direction":"ascending"}' +
        'sort.doneHeader {"header":"sort.word.headerColumn"}' +
        'sort.doneFooter {"n":2,"lines":"sort.word.columns","place":"sort.word.rightOf"}' +
        'sort.doneOtherLinesOne {"lines":"sort.word.columns"}'
    );

    // No column of headers at the left of the range: the row goes by its number.
    const byNumber = sortDoneMessage(summary({ headerLines: 0 }), { ...across, hasHeader: false }, () => '', t);
    expect(byNumber).toBe(
      `sort.done {"n":5,"lines":"sort.word.columns","key":"${row3}","direction":"ascending"}`
    );
  });

  it('names the list a sort goes by, in place of a direction', () => {
    const listed: SortRequest = { range, keys: [{ by: 1, direction: 'asc', list: ['Low', 'Mid', 'High'] }] };
    expect(sortDoneMessage(summary({ headerLines: 0 }), listed, () => '', t)).toBe(
      `sort.done {"n":5,"lines":"sort.word.rows","key":"${columnB}","direction":"${byList}"}`
    );
  });
});

describe('the sentence of a refused sort', () => {
  it('words each reason in the language of the interface', () => {
    expect(sortRefusalText(new SortRefusal('B2', '=B$3'), range, 'A1:F8', t)).toBe(
      'sort.brokenFormula {"cell":"B2","formula":"=B$3","line":"sort.word.row"}'
    );
    expect(sortRefusalText(new SortProblem('filter-range', 'part of a filter'), range, 'A1:F8', t)).toBe(
      'sort.filterRange {"range":"A1:F8"}'
    );
    expect(sortRefusalText(new SortProblem('filter-across', 'touches a filter'), range, 'A1:F8', t)).toBe(
      'sort.filterAcross {"range":"A1:F8"}'
    );
    expect(sortRefusalText(new SortProblem('need-data', 'too few rows'), range, '', t)).toBe(
      'sort.needData {"range":"A2:F7","lines":"sort.word.rows","header":"sort.word.headerRow","total":"sort.word.totalRow"}'
    );
    expect(sortRefusalText(new SortProblem('need-range', 'one row'), range, '', t)).toBe(
      'sort.needRange {"lines":"sort.word.rows"}'
    );
    expect(sortRefusalText(new SortProblem('merged', 'merged cells'), range, '', t)).toBe(
      'sort.merged {"range":"A2:F7","place":"sort.word.belowThem"}'
    );
    expect(sortRefusalText(new SortProblem('no-key', 'no key'), range, '', t)).toBe(
      'sort.noKey {"key":"sort.word.row"}'
    );
  });

  it('names a column, and what lies right of the data, when the sort runs from left to right', () => {
    expect(sortRefusalText(new SortRefusal('B2', '=B$3'), range, '', t, 'leftToRight')).toBe(
      'sort.brokenFormula {"cell":"B2","formula":"=B$3","line":"sort.word.column"}'
    );
    expect(sortRefusalText(new SortProblem('need-data', 'too few'), range, '', t, 'leftToRight')).toBe(
      'sort.needData {"range":"A2:F7","lines":"sort.word.columns","header":"sort.word.headerColumn","total":"sort.word.totalColumn"}'
    );
    expect(sortRefusalText(new SortProblem('need-range', 'one column'), range, '', t, 'leftToRight')).toBe(
      'sort.needRange {"lines":"sort.word.columns"}'
    );
    expect(sortRefusalText(new SortProblem('merged', 'merged cells'), range, '', t, 'leftToRight')).toBe(
      'sort.merged {"range":"A2:F7","place":"sort.word.rightOfThem"}'
    );
    expect(sortRefusalText(new SortProblem('no-key', 'no key'), range, '', t, 'leftToRight')).toBe(
      'sort.noKey {"key":"sort.word.column"}'
    );
  });

  it('leaves a reason the interface has no words for as the engine says it', () => {
    const outside = new SortProblem('key-outside', 'Column C is outside the range.');
    expect(sortRefusalText(outside, range, '', t)).toBe('Column C is outside the range.');
    expect(sortRefusalText(new Error('Something else.'), range, '', t)).toBe('Something else.');
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { extensionRegistry } from '../extensions/registry';
import { takeOverNames } from './nameFiles';

const WORKBOOK = {
  sheets: [{ name: 'Sheet1', data: [[1]] }],
  definedNames: [{ name: 'Inside', expression: '=Sheet1!$A$1' }],
  foreignNames: [
    { name: 'Outside', definition: '[1]Sheet1!$A$1', comment: 'From the other file', sheetIndex: 0 },
    { name: 'Column', definition: 'Table1[Amount]' },
  ],
};

afterEach(() => {
  extensionRegistry.namedRangeProviders.length = 0;
});

describe('the names a reader could not take over', () => {
  it('are dropped and named when no extension knows them', () => {
    expect(takeOverNames(WORKBOOK)).toEqual({
      definedNames: [{ name: 'Inside', expression: '=Sheet1!$A$1' }],
      dropped: ['Outside', 'Column'],
      reaching: [],
    });
  });

  it('are told apart from a name the reader refused for what it stands for', () => {
    const taken = takeOverNames({ ...WORKBOOK, unsafeNames: [{ name: 'Call', risk: 'dde' }] });

    expect(taken).toEqual({
      definedNames: [{ name: 'Inside', expression: '=Sheet1!$A$1' }],
      dropped: ['Outside', 'Column'],
      reaching: ['Call'],
    });
  });

  it('are spelled by the extension that knows them, keeping their sheet and comment', () => {
    extensionRegistry.namedRangeProviders.push({
      provide: (name) => (name.name === 'Outside' ? 'Sheet1!$A$1*2' : null),
    });

    expect(takeOverNames(WORKBOOK)).toEqual({
      definedNames: [
        { name: 'Inside', expression: '=Sheet1!$A$1' },
        { name: 'Outside', expression: 'Sheet1!$A$1*2', comment: 'From the other file', sheetIndex: 0 },
      ],
      dropped: ['Column'],
      reaching: [],
    });
  });

  it('go to the first extension that answers, and past one that fails', () => {
    extensionRegistry.namedRangeProviders.push(
      { provide: () => null },
      {
        provide: () => {
          throw new Error('The link could not be followed.');
        },
      },
      { provide: (name) => (name.name === 'Outside' ? '42' : '') }
    );

    expect(takeOverNames(WORKBOOK)).toEqual({
      definedNames: [
        { name: 'Inside', expression: '=Sheet1!$A$1' },
        { name: 'Outside', expression: '42', comment: 'From the other file', sheetIndex: 0 },
      ],
      dropped: ['Column'],
      reaching: [],
    });
  });

  it('leave a file without names as it is', () => {
    expect(takeOverNames({ sheets: [{ name: 'Sheet1', data: [[1]] }] })).toEqual({
      definedNames: [],
      dropped: [],
      reaching: [],
    });
  });
});

import { describe, expect, it } from 'vitest';
import {
  formulaReadsCell,
  readsOwnColumnSpan,
  readsOwnRowSpan,
  shiftFormulaRefs,
} from './formulaShift';

describe('the shift of the references of a formula', () => {
  it('moves a relative row and column with the formula', () => {
    expect(shiftFormulaRefs('=A1*2', 2, 1)).toBe('=B3*2');
    expect(shiftFormulaRefs('=A1+B2', 1, 0)).toBe('=A2+B3');
  });

  it('leaves an absolute reference where it is', () => {
    expect(shiftFormulaRefs('=$A$1*2', 3, 3)).toBe('=$A$1*2');
    expect(shiftFormulaRefs('=A$1*2', 3, 0)).toBe('=A$1*2');
    expect(shiftFormulaRefs('=$A1*2', 0, 3)).toBe('=$A1*2');
  });

  it('moves both ends of a range, so it keeps its size', () => {
    expect(shiftFormulaRefs('=SUM(B1:B5)', 2, 1)).toBe('=SUM(C3:C7)');
  });

  it('leaves the text in quotes alone', () => {
    expect(shiftFormulaRefs('=IF(A1>0,"A1 is A1",0)', 2, 1)).toBe('=IF(B3>0,"A1 is A1",0)');
  });

  it('leaves the name of a function alone', () => {
    expect(shiftFormulaRefs('=LOG10(A1)', 2, 1)).toBe('=LOG10(B3)');
    expect(shiftFormulaRefs('=SUM(A1,B1)', 1, 1)).toBe('=SUM(B2,C2)');
  });

  it('leaves a name of a sheet alone and moves the cell it names', () => {
    expect(shiftFormulaRefs('=Sheet1!A1', 1, 1)).toBe('=Sheet1!B2');
    expect(shiftFormulaRefs("='My Sheet'!A1", 1, 0)).toBe("='My Sheet'!A2");
  });

  it('writes a reference that leaves the sheet as the error a spreadsheet writes', () => {
    expect(shiftFormulaRefs('=A1', 0, -1)).toBe('=#REF!');
    expect(shiftFormulaRefs('=A1', -2, 0)).toBe('=#REF!');
  });

  it('leaves a formula that does not move as it is', () => {
    expect(shiftFormulaRefs('=A1', 0, 0)).toBe('=A1');
    expect(shiftFormulaRefs('text', 2, 2)).toBe('text');
  });

  it('lets only the references to the moving rows follow a formula a sort carries', () => {
    const movingRows = { axis: 'row', min: 2, max: 6 } as const;
    // A row of the block follows the formula; a row outside it - a header, a total - stays.
    expect(shiftFormulaRefs('=A$2+B7', 2, 0, movingRows)).toBe('=A$2+B9');
    expect(shiftFormulaRefs('=SUM(B3:B7)', 2, 0, movingRows)).toBe('=SUM(B5:B9)');
    expect(shiftFormulaRefs('=SUM(B1:B2)+B8', 2, 0, movingRows)).toBe('=SUM(B1:B2)+B8');
    expect(shiftFormulaRefs('=B$2', 2, 0, movingRows)).toBe('=B$2');
  });

  it('lets only the references to the moving columns follow a formula a sort from left to right carries', () => {
    // The columns C to G move.
    const movingColumns = { axis: 'col', min: 2, max: 6 } as const;
    // A column of the block follows the formula; a column outside it stays, and so does a fixed one.
    expect(shiftFormulaRefs('=SUM(C3:G3)', 0, 2, movingColumns)).toBe('=SUM(E3:I3)');
    expect(shiftFormulaRefs('=SUM(A3:B3)+C3', 0, 2, movingColumns)).toBe('=SUM(A3:B3)+E3');
    expect(shiftFormulaRefs('=$C2+C$3', 0, 2, movingColumns)).toBe('=$C2+E$3');
    // A reference to another sheet does not move while a sort carries the formula.
    expect(shiftFormulaRefs('=Sheet2!C3', 0, 2, movingColumns)).toBe('=Sheet2!C3');
  });

  it('leaves a reference to another sheet where it is while a sort carries the formula', () => {
    const movingRows = { axis: 'row', min: 2, max: 6, sheetName: 'Sheet1' } as const;
    expect(shiftFormulaRefs('=Sheet2!A5', 2, 0, movingRows)).toBe('=Sheet2!A5');
    expect(shiftFormulaRefs("='My Sheet'!A5", 2, 0, { ...movingRows, sheetName: 'My Sheet' })).toBe("='My Sheet'!A7");
    expect(shiftFormulaRefs('=Sheet1!A5', 2, 0, movingRows)).toBe('=Sheet1!A7');
  });

  it('tells whether a formula reads a cell of the sheet it stands on', () => {
    expect(formulaReadsCell('=B4*2', 3, 1, 'Sheet1')).toBe(true);
    expect(formulaReadsCell('=SUM(B2:B6)', 3, 1, 'Sheet1')).toBe(true);
    expect(formulaReadsCell('=SUM(B2:B6)', 3, 2, 'Sheet1')).toBe(false);
    expect(formulaReadsCell('=Sheet2!B4', 3, 1, 'Sheet1')).toBe(false);
    expect(formulaReadsCell('=Sheet1!B4', 3, 1, 'Sheet1')).toBe(true);
    expect(formulaReadsCell('=LOG10(B4)+B4', 3, 1, 'Sheet1')).toBe(true);
  });

  it('tells whether a formula reads a span of rows of its own column, the way a total does', () => {
    expect(readsOwnColumnSpan('=SUM(B3:B7)', 1)).toBe(true);
    expect(readsOwnColumnSpan('=SUM($B$3:$B$7)', 1)).toBe(true);
    expect(readsOwnColumnSpan('=B3-C3', 1)).toBe(false);
    expect(readsOwnColumnSpan('=SUM(B3:C3)', 1)).toBe(false);
    expect(readsOwnColumnSpan('=VLOOKUP(A3,$G$3:$H$9,2,FALSE)', 0)).toBe(false);
    expect(readsOwnColumnSpan('=SUM(Sheet2!B3:B7)', 1)).toBe(false);
  });

  it('tells whether a formula reads a span of columns of its own row, the way a total does from left to right', () => {
    expect(readsOwnRowSpan('=SUM(B3:F3)', 2)).toBe(true);
    expect(readsOwnRowSpan('=SUM($B$3:$F$3)', 2)).toBe(true);
    expect(readsOwnRowSpan('=B3-B4', 2)).toBe(false);
    expect(readsOwnRowSpan('=SUM(B3:B4)', 2)).toBe(false);
    expect(readsOwnRowSpan('=SUM(Sheet2!B3:F3)', 2)).toBe(false);
  });
});

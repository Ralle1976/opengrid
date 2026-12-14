import { describe, expect, it } from 'vitest';
import { absolutizeExpression, nameProblem, renameNameInFormula, usesColumnSpan, usesName } from './nameRules';

describe('name rules', () => {
  it('spells the references of an expression absolute and with their sheet', () => {
    expect(absolutizeExpression('=SUM(A1:A3)', 'Sheet 1')).toBe("=SUM('Sheet 1'!$A$1:$A$3)");
    expect(absolutizeExpression('=SUM(Sheet2!A1:B2,C3)', 'Sheet1')).toBe('=SUM(Sheet2!$A$1:$B$2,Sheet1!$C$3)');
    expect(absolutizeExpression('=SUM(Sheet2!$A$1:B2)', 'Sheet1')).toBe('=SUM(Sheet2!$A$1:$B$2)');
    expect(absolutizeExpression('=SUM(Sheet2!A1:B2)', 'Sheet1')).toBe('=SUM(Sheet2!$A$1:$B$2)');
    expect(absolutizeExpression('=SUM(Sheet2!A1:B2,C3:C4)', 'Sheet1')).toBe(
      '=SUM(Sheet2!$A$1:$B$2,Sheet1!$C$3:$C$4)'
    );
  });

  it('leaves strings, functions, numbers and broken references as they are', () => {
    expect(absolutizeExpression('="A1"&LOG10(A1)+1.5E2', 'S')).toBe('="A1"&LOG10(S!$A$1)+1.5E2');
    expect(absolutizeExpression('=IF(A1>DATE(2024,1,1),"x",B1)', 'S')).toBe(
      '=IF(S!$A$1>DATE(2024,1,1),"x",S!$B$1)'
    );
    expect(absolutizeExpression('=#REF!+A1', 'S')).toBe('=#REF!+S!$A$1');
    expect(absolutizeExpression('=SUM(Tax.Rate)+Net', 'S')).toBe('=SUM(Tax.Rate)+Net');
  });

  it('reads a sheet in quotes of either kind', () => {
    expect(absolutizeExpression("='My Sheet'!A1+'It''s'!B2:B3", 'S')).toBe(
      "='My Sheet'!$A$1+'It''s'!$B$2:$B$3"
    );
    expect(absolutizeExpression('="My Sheet"!A1', 'S')).toBe('="My Sheet"!$A$1');
    expect(absolutizeExpression('="Total"!A1+"Total"', 'S')).toBe('="Total"!$A$1+"Total"');
  });

  it('tells why letters cannot be a name', () => {
    for (const fine of ['Tax', 'Tax.Rate_2024', ' Umsatz ', 'Größe', 'École', 'R', 'C', 'sheet']) {
      expect(nameProblem(fine), fine).toBeNull();
    }
    expect(nameProblem('')).toBe('name.empty');
    expect(nameProblem('X'.repeat(256))).toBe('name.long');
    for (const odd of ['1x', 'a b', '$A$1', 'a-b', 'Umsatz:']) {
      expect(nameProblem(odd), odd).toBe('name.characters');
    }
    for (const cell of ['A1', 'XFD1048576', 'Sheet1', 'SHEET1', 'R1C1', 'RC', 'R0C0', 'RC1', 'R1C']) {
      expect(nameProblem(cell), cell).toBe('name.cell');
    }
  });

  it('finds a name in a formula where it stands alone', () => {
    for (const reading of ['=SUM(Total)*2', '=total', '=Sheet2!Total', '=SUM(Tax.Rate)']) {
      expect(usesName(reading, reading.includes('Tax') ? 'Tax.Rate' : 'Total'), reading).toBe(true);
    }
    for (const other of ['="Total"', '=Total!A1', '=Totals+Total_1', '=SUM(Tax.Rate)']) {
      expect(usesName(other, 'Total'), other).toBe(false);
    }
    expect(usesName('=SUM(Tax)', 'Tax.Rate')).toBe(false);
  });

  it('points every read of a name at its new letters', () => {
    expect(renameNameInFormula('=SUM(Total)+"Total"&Total_1', 'Total', 'Grand')).toBe(
      '=SUM(Grand)+"Total"&Total_1'
    );
    expect(renameNameInFormula('=TOTAL!A1+total*2', 'Total', 'Sum')).toBe('=TOTAL!A1+Sum*2');
  });

  it('sees a span of whole columns, outside of strings', () => {
    expect(usesColumnSpan('=SUM(S!$A:$B)')).toBe(true);
    expect(usesColumnSpan('=SUM(A:A)+1')).toBe(true);
    expect(usesColumnSpan('=SUM(S!$A$1:$B$2)')).toBe(false);
    expect(usesColumnSpan('="A:B"')).toBe(false);
  });
});

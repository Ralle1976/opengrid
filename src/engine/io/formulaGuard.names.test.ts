// The names a file brings whose expression would make another program act: the guard
// takes none of them over, and the file is told which names it left out.

import { describe, expect, it } from 'vitest';
import type { WorkbookEngine } from '../workbookEngine';
import { idOf, nameLedger } from '../testFixtures';
import { buildWorkbookFile } from './index';
import { takeOverNames } from '../nameFiles';
import { escapeXmlText } from './xml';
import { patchZipEntry, readZipEntry, workbookBytes, xlsxWithNames } from './testFixtures';
import { DDE, NET, parsedOf, sheetPart } from './formulaGuardFixture';

describe('a name whose expression would make another program act (G2-12)', () => {
  it('is taken over from an .xlsx by nobody, and comes back under its name', () => {
    const parsed = parsedOf(
      xlsxWithNames(
        [['Data', [[1]]]],
        [
          { name: 'Feed', ref: NET },
          { name: 'Values', ref: 'Data!$A$1' },
          { name: 'Runner', ref: DDE },
        ]
      ),
      'names.xlsx'
    );

    expect(parsed.definedNames).toEqual([{ name: 'Values', expression: '=Data!$A$1' }]);
    // It is told apart from a name nobody answered for: it gets a sentence of its own.
    expect(parsed.foreignNames).toBeUndefined();
    expect(parsed.unsafeNames).toEqual([
      { name: 'Feed', risk: 'network' },
      { name: 'Runner', risk: 'dde' },
    ]);
    expect(takeOverNames(parsed)).toEqual({
      definedNames: [{ name: 'Values', expression: '=Data!$A$1' }],
      dropped: [],
      reaching: ['Feed', 'Runner'],
    });
  });

  it('is taken over from an .xlsx by nobody for what the audit found either', () => {
    const parsed = parsedOf(
      xlsxWithNames(
        [['Data', [[1]]]],
        [
          { name: 'Call', ref: 'DDE("cmd","/C calc","A0")' },
          { name: 'Link', ref: '[1]Übersicht!A1' },
          { name: 'Feed', ref: 'IMPORTFEED("https://example.invalid/feed")' },
        ],
      ),
      'audit-names.xlsx'
    );

    expect(parsed.definedNames).toBeUndefined();
    expect(parsed.unsafeNames).toEqual([
      { name: 'Call', risk: 'dde' },
      { name: 'Link', risk: 'external' },
      { name: 'Feed', risk: 'network' },
    ]);
  });

  it('is taken over from an .ods by nobody as well', () => {
    const parsed = parsedOf(
      patchZipEntry(workbookBytes('ods', [['Data', [[1]]]]), 'content.xml', (content) =>
        content.replace(
          '</office:spreadsheet>',
          () =>
            '<table:named-expressions>' +
            `<table:named-expression table:name="Feed" table:base-cell-address="$Data.$A$1" table:expression="of:=${escapeXmlText(NET)}"/>` +
            `<table:named-expression table:name="Runner" table:base-cell-address="$Data.$A$1" table:expression="of:=${escapeXmlText(DDE)}"/>` +
            '<table:named-range table:name="Values" table:base-cell-address="$Data.$A$1" table:cell-range-address="$Data.$A$1"/>' +
            '</table:named-expressions></office:spreadsheet>'
        )
      ),
      'names.ods'
    );

    expect(parsed.definedNames).toEqual([{ name: 'Values', expression: '=Data!$A$1' }]);
    expect(parsed.unsafeNames).toEqual([
      { name: 'Feed', risk: 'network' },
      { name: 'Runner', risk: 'dde' },
    ]);
  });

  /** A ledger with an honest name, one that calls into the network, and a formula that reads it. */
  function ledger(): WorkbookEngine {
    const engine = nameLedger();
    engine.names.define({ name: 'Rate', expression: '0.19', contextSheetId: idOf(engine) });
    engine.names.define({ name: 'Feed', expression: NET, contextSheetId: idOf(engine) });
    engine.setCellInput(0, 3, 0, '=Feed');
    return engine;
  }

  it.each(['xlsx', 'ods'] as const)('is left out of an .%s, and the file is told so', (kind) => {
    const engine = ledger();
    const names = engine.names.list().map((entry) => entry.name);
    const file = buildWorkbookFile(engine, ['Sheet1', 'Sheet2'], kind);
    engine.destroy();
    const part = sheetPart(file.bytes, kind) + (kind === 'xlsx' ? readZipEntry(file.bytes, 'xl/workbook.xml') : '');

    // The gate stands whatever made the name: a name the grid holds is not written as long as it reads so.
    expect(names).toContain('Feed');
    expect(file.unsafeNames).toEqual(['Feed']);
    expect(part).toContain('Rate');
    expect(part).not.toContain('WEBSERVICE');
  });

  it.each(['xlsx', 'ods'] as const)('is left out of an .%s for what the audit found, and the file is told so', (kind) => {
    // A name is defined in the grid only where the engine parses it; the call to the other program is one it takes.
    const engine = nameLedger();
    engine.names.define({ name: 'Call', expression: 'DDE("cmd","/C calc","A0")', contextSheetId: idOf(engine) });
    const file = buildWorkbookFile(engine, ['Sheet1', 'Sheet2'], kind);
    engine.destroy();
    const part = sheetPart(file.bytes, kind) + (kind === 'xlsx' ? readZipEntry(file.bytes, 'xl/workbook.xml') : '');

    expect(file.unsafeNames).toEqual(['Call']);
    expect(part).not.toContain('DDE');
  });
});
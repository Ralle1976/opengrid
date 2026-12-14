// A pivot travels into a file and back out of it: the values stand as ordinary
// cells, the definition rides along its own extension, and a file that spells it
// wrong keeps the rest of the workbook.

import { describe, expect, it } from 'vitest';
import { buildOdsBytes, buildXlsxBytes } from './export';
import { injectOdsPivots, injectXlsxPivots } from './pivotXml';
import { patchZipEntry, readZipEntry } from './testFixtures';
import type { FileFormat } from './pivotRoundtripFixture';
import { DATA, FILES, REFRESHED, STORED, TABLE, definition, grid, loaded, opened, partsOf, sheetsOf, withPivot } from './pivotRoundtripFixture';

describe('a pivot in a file', () => {
  it.each<FileFormat>(FILES)(
    'travels through an .$format file, with its values as ordinary cells',
    ({ build, file }) => {
      const engine = withPivot();
      const sheets = sheetsOf(build(engine, ['Data', 'Pivot']), file);

      expect(sheets.map((sheet) => sheet.name)).toEqual(['Data', 'Pivot']);
      // The definition belongs to the sheet it writes into, and to no other.
      expect(sheets[1].pivot).toEqual(STORED);
      expect('pivot' in sheets[0]).toBe(false);
      // What the file gives back is what the sheet held: a text, a number or nothing, never a formula.
      expect(sheets[1].data).toEqual(TABLE);
      expect(Object.values(sheets[1].styles ?? {}).some((style) => style.bold)).toBe(true);
      expect(sheets[0].data).toEqual(DATA);
    }
  );

  it.each<FileFormat>(FILES)(
    'is found under the name of its source when the .$format file is opened again',
    ({ build, file }) => {
      const engine = loaded(sheetsOf(build(withPivot(), ['Data', 'Pivot']), file));
      expect(engine.getSheets()[1].pivot).toEqual(STORED);

      // The table is built again from the sheet it names, as one step of the history.
      engine.setCellInput(0, 1, 2, '70');
      engine.pivots.refresh(1);
      expect(grid(engine, 1, 5, 4)).toEqual(REFRESHED);
      engine.undo();
      expect(grid(engine, 1, 5, 4)).toEqual(TABLE);
    }
  );

  it('is not looked for while no sheet holds one, so a file without a pivot stays as it was', () => {
    const engine = opened();
    const bytes = new Uint8Array([1, 2, 3]);
    // The bytes come back as they are: the package is not even opened.
    expect(injectXlsxPivots(bytes, engine)).toBe(bytes);
    expect(injectOdsPivots(bytes, engine)).toBe(bytes);
    for (const { build, file } of FILES) {
      const sheets = sheetsOf(build(engine, ['Data']), file);
      expect(sheets.map((sheet) => sheet.name)).toEqual(['Data']);
      expect(sheets[0].data).toEqual(DATA);
      expect('pivot' in sheets[0]).toBe(false);
    }
  });

  it('is neither written nor read as a pivot of the file format itself', () => {
    // The target is named without the word, so that a look for it finds a part of the format and no name.
    const engine = opened();
    engine.pivots.insert('Summary', definition());
    const xlsx = buildXlsxBytes(engine, ['Data', 'Summary']);
    expect(readZipEntry(xlsx, 'xl/workbook.xml')).not.toMatch(/pivot/i);
    expect(readZipEntry(xlsx, 'xl/worksheets/sheet2.xml')).not.toMatch(/pivotTable|pivotCache/);
    expect(partsOf(xlsx).filter((path) => /pivot/i.test(path))).toEqual([]);
    const ods = buildOdsBytes(engine, ['Data', 'Summary']);
    expect(readZipEntry(ods, 'content.xml')).not.toContain('data-pilot');

    // A file of another program that carries a pivot of its own opens, and without one.
    const foreignXlsx = patchZipEntry(
      buildXlsxBytes(opened(), ['Data']),
      'xl/workbook.xml',
      (xml) => xml.replace('</sheets>', '</sheets><pivotCaches><pivotCache cacheId="1" r:id="rId9"/></pivotCaches>')
    );
    expect('pivot' in sheetsOf(foreignXlsx, 'foreign.xlsx')[0]).toBe(false);
    const foreignOds = patchZipEntry(buildOdsBytes(engine, ['Data']), 'content.xml', (xml) =>
      xml.replace(
        '</office:spreadsheet>',
        '<table:data-pilot-tables><table:data-pilot-table table:name="Region"><table:data-pilot-field table:source-field-name="Region" table:orientation="row"/></table:data-pilot-table></table:data-pilot-tables></office:spreadsheet>'
      )
    );
    const sheets = sheetsOf(foreignOds, 'foreign.ods');
    expect(sheets.map((sheet) => sheet.name)).toEqual(['Data']);
    expect('pivot' in sheets[0]).toBe(false);
  });

  it.each<FileFormat>(FILES)(
    'is left out when the .$format file spells it wrong, and the rest of the file stays',
    ({ build, file, part }) => {
      const bytes = build(withPivot(), ['Data', 'Pivot']);
      const xml = readZipEntry(bytes, part);
      // A definition that stands in the file for real, with one part spelled another way each time.
      const pivot = /<og:pivot[\s\S]*?<\/og:pivot>/.exec(xml)?.[0] ?? '';
      expect(pivot).toContain('agg="sum"');
      const wrong = [
        pivot.replace('agg="sum"', 'agg="median"'),
        pivot.replace('maxRow="3"', 'maxRow="many"'),
        pivot.replace('version="1"', 'version="2"'),
        pivot.replace('source="Data"', 'source=""'),
        pivot.replace('maxCol="2"', 'maxCol="70000"'),
        pivot.replace(/<og:field[\s\S]*<\/og:pivot>/, '</og:pivot>'),
        pivot.replace('kind="value" col="2"', 'kind="value" col="70000"'),
      ];
      expect(wrong.every((spelling) => spelling !== pivot)).toBe(true);

      for (const spelling of wrong) {
        const patched = patchZipEntry(bytes, part, (content) => content.replace(pivot, () => spelling));
        const sheets = sheetsOf(patched, file);
        expect(sheets.map((sheet) => sheet.name)).toEqual(['Data', 'Pivot']);
        expect('pivot' in sheets[1]).toBe(false);
        expect(sheets[1].data).toEqual(TABLE);
      }
    }
  );

  it.each<FileFormat>(FILES)(
    'keeps a name of its source that the .$format file has to escape',
    ({ build, file }) => {
      const name = 'Sales & "Co" <EU>';
      const sheets = sheetsOf(build(withPivot(name), [name, 'Pivot']), file);
      expect(sheets.map((sheet) => sheet.name)).toEqual([name, 'Pivot']);
      expect(sheets[1].pivot).toEqual({
        ...STORED,
        source: { ...STORED.source, sheetName: name },
      });
    }
  );

  it('follows a source sheet that gets another name on its way into the workbook', () => {
    const sheets = sheetsOf(buildXlsxBytes(withPivot(), ['Data', 'Pivot']), 'pivot.xlsx');
    // The engine tells two sheets apart that differ in case alone, so the source gets another name.
    const engine = loaded([{ name: 'DATA', data: [['other']] }, ...sheets]);

    expect(engine.getSheets().map((sheet) => sheet.name)).toEqual(['DATA', 'Data (2)', 'Pivot']);
    expect(engine.getSheets()[2].pivot?.source.sheetName).toBe('Data (2)');
    engine.setCellInput(1, 1, 2, '70');
    engine.pivots.refresh(2);
    expect(grid(engine, 2, 5, 4)).toEqual(REFRESHED);
  });

  it('keeps the names of the header row only as a whole set', () => {
    const sheets = sheetsOf(buildXlsxBytes(withPivot(), ['Data', 'Pivot']), 'pivot.xlsx');
    const kept = { ...sheets[1], pivot: { ...STORED, fieldNames: ['Region'] } };
    const engine = loaded([sheets[0], kept]);

    // A half set would hold the header to "undefined" in two columns, so the refresh holds it to nothing.
    expect(engine.getSheets()[1].pivot).toEqual(definition());
    engine.pivots.refresh(1);
    expect(grid(engine, 1, 5, 4)).toEqual(TABLE);
  });
});
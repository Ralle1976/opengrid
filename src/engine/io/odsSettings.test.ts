import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, parseWorkbookBuffer } from './index';
import {
  buildOdsSettingsXml,
  injectOdsSettings,
  parseOdsSettingsFromBuffer,
  parseOdsSettingsFreeze,
} from './odsSettings';
import { readZipEntry, toBuffer, workbookBytes, zipWith } from './testFixtures';

function assertWellFormedXml(xml: string): void {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const err = doc.querySelector('parsererror');
  expect(err?.textContent ?? null).toBeNull();
}

describe('ODS freeze band (settings.xml)', () => {
  it('builds settings.xml whose read returns the frozen bands', () => {
    const xml = buildOdsSettingsXml([
      { name: 'Ledger', rows: 1, cols: 0 },
      { name: 'Notes', rows: 0, cols: 2 },
      { name: 'Plain', rows: 0, cols: 0 },
    ]);
    const bands = parseOdsSettingsFreeze(xml);
    expect(bands.get('Ledger')).toEqual({ rows: 1, cols: 0 });
    expect(bands.get('Notes')).toEqual({ rows: 0, cols: 2 });
    expect(bands.get('Plain')).toEqual({ rows: 0, cols: 0 });
    expect(xml).toContain('office:version="1.2"');
  });

  it('reads a LibreOffice-style settings.xml with foreign entries and entities', () => {
    const lo = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<office:document-settings xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"',
      ' xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0" office:version="1.3">',
      '<office:settings>',
      '<config:config-item-set config:name="ooo:view-settings">',
      '<config:config-item config:name="VisibleAreaWidth" config:type="int">16839</config:config-item>',
      '<config:config-item-map-indexed config:name="Views">',
      '<config:config-item-map-entry>',
      '<config:config-item config:name="ViewId" config:type="string">view1</config:config-item>',
      '<config:config-item config:name="ActiveTable" config:type="string">Ledger</config:config-item>',
      '<config:config-item-map-named config:name="Tables">',
      '<config:config-item-map-entry config:name="Ledger">',
      '<config:config-item config:name="CursorPositionX" config:type="int">3</config:config-item>',
      '<config:config-item config:name="VerticalSplitMode" config:type="short">2</config:config-item>',
      '<config:config-item config:name="VerticalSplitTwips" config:type="int">510</config:config-item>',
      '<config:config-item config:name="HorizontalSplitMode" config:type="short">0</config:config-item>',
      '<config:config-item config:name="HorizontalSplitTwips" config:type="int">0</config:config-item>',
      '<config:config-item config:name="PositionBottom" config:type="int">20</config:config-item>',
      '</config:config-item-map-entry>',
      '<config:config-item-map-entry config:name="A&lt;B &amp; Co">',
      '<config:config-item config:name="HorizontalSplitMode" config:type="short">2</config:config-item>',
      '<config:config-item config:name="HorizontalSplitTwips" config:type="int">256</config:config-item>',
      '</config:config-item-map-entry>',
      '</config:config-item-map-named>',
      '</config:config-item-map-entry>',
      '</config:config-item-map-indexed>',
      '</config:config-item-set>',
      '<config:config-item-set config:name="ooo:configuration-settings">',
      '<config:config-item config:name="PrinterSetup" config:type="base64Binary">aa</config:config-item>',
      '</config:config-item-set>',
      '</office:settings>',
      '</office:document-settings>',
    ].join('');
    const holder = zipWith([['settings.xml', lo]]);
    const bands = parseOdsSettingsFromBuffer(toBuffer(holder));
    expect(bands.get('Ledger')).toEqual({ rows: 2, cols: 0 });
    expect(bands.get('A<B & Co')).toEqual({ rows: 0, cols: 1 });
  });

  it('carries the frozen band of the open workbook in the ODS export and reads it back', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, 'Header');
    engine.setCellInput(0, 1, 0, 'Row label');
    engine.setFreezePanes(0, 1, 1);
    const names = engine.getSheets().map((sheet) => sheet.name);
    const bytes = buildOdsBytes(engine, names);
    engine.destroy();

    const manifest = readZipEntry(bytes, 'META-INF/manifest.xml');
    expect(manifest).toContain('full-path="settings.xml"');
    expect(manifest).toContain('</manifest:manifest>');
    assertWellFormedXml(manifest);
    assertWellFormedXml(readZipEntry(bytes, 'settings.xml'));

    const [sheet] = parseWorkbookBuffer(toBuffer(bytes), 'ledger.ods');
    expect(sheet.frozenRows).toBe(1);
    expect(sheet.frozenCols).toBe(1);
  });

  it('carries each sheet\'s own band in a multi-sheet export', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('First');
    engine.setCellInput(0, 0, 0, 'a');
    const second = engine.addSheet()[1].name;
    engine.setFreezePanes(0, 2, 0);
    engine.setFreezePanes(1, 0, 3);
    const names = engine.getSheets().map((sheet) => sheet.name);
    const [first, other] = parseWorkbookBuffer(toBuffer(buildOdsBytes(engine, names)), 'two.ods');
    engine.destroy();
    expect(first.frozenRows).toBe(2);
    expect(first.frozenCols).toBe(0);
    expect(other.frozenRows).toBe(0);
    expect(other.frozenCols).toBe(3);
    expect(names).toEqual(['First', second]);
  });

  it('refreshes the band inside a settings.xml the file brought along', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, 'x');
    engine.setFreezePanes(0, 1, 0);
    const lo = buildOdsSettingsXml([
      { name: 'Sheet1', rows: 5, cols: 0 },
      { name: 'FromLibreOffice', rows: 9, cols: 1 },
    ]);
    const package_ = zipWith([
      ['mimetype', 'application/vnd.oasis.opendocument.spreadsheet'],
      ['content.xml', '<office:document-content/>'],
      ['settings.xml', lo],
      ['META-INF/manifest.xml', '<manifest:manifest/>'],
    ]);
    const bytes = injectOdsSettings(new Uint8Array(toBuffer(package_)), engine);
    engine.destroy();

    const bands = parseOdsSettingsFromBuffer(toBuffer(bytes));
    expect(bands.get('Sheet1')).toEqual({ rows: 1, cols: 0 });
    // A table the workbook does not know keeps its entry untouched.
    expect(bands.get('FromLibreOffice')).toEqual({ rows: 9, cols: 1 });
    assertWellFormedXml(readZipEntry(bytes, 'settings.xml'));
    const manifest = readZipEntry(bytes, 'META-INF/manifest.xml');
    expect(manifest).toContain('</manifest:manifest>');
    assertWellFormedXml(
      manifest.replace('<manifest:manifest', '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"')
    );
  });

  it('adds settings.xml with its manifest entry to a package that has none', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, 'x');
    engine.setFreezePanes(0, 0, 2);
    const bare = workbookBytes('ods', [['Sheet1', [['x']]]]);
    const bytes = injectOdsSettings(new Uint8Array(toBuffer(bare)), engine);
    engine.destroy();

    const bands = parseOdsSettingsFromBuffer(toBuffer(bytes));
    expect(bands.get('Sheet1')).toEqual({ rows: 0, cols: 2 });
    const manifest = readZipEntry(bytes, 'META-INF/manifest.xml');
    expect(manifest).toContain('full-path="settings.xml"');
    expect(manifest).toContain('</manifest:manifest>');
    assertWellFormedXml(manifest);
    // The workbook itself still opens: the package stays a readable spreadsheet.
    const [sheet] = parseWorkbookBuffer(toBuffer(bytes), 'still.ods');
    expect(sheet.frozenRows).toBe(0);
    expect(sheet.frozenCols).toBe(2);
  });

  it('imports a workbook without settings.xml with no band at all', () => {
    const bytes = workbookBytes('ods', [['Sheet1', [['x']]]]);
    expect(parseOdsSettingsFromBuffer(toBuffer(bytes)).size).toBe(0);
    const [sheet] = parseWorkbookBuffer(toBuffer(bytes), 'plain.ods');
    expect(sheet.frozenRows ?? 0).toBe(0);
    expect(sheet.frozenCols ?? 0).toBe(0);
  });
});

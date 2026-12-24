import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { WorkbookEngine } from '../workbookEngine';
import { buildXlsxBytes } from './export';
import { parseWorkbookBuffer } from './workbookImport';
import { readZipEntry, toBuffer } from './testFixtures';

// The file the visual proof and the buyer veto bring (#56): whole yen the way Excel spells them,
// and a pound with its decimals. The export has to write these very codes back, not the
// `#,##0.00` the catalog spells a money with.
const YEN_FORMAT = '[$¥-411]#,##0';
const POUND_FORMAT = '[$£-809]#,##0.00';

function foreignFile(): Uint8Array<ArrayBuffer> {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([[1234.5], [99.5]]);
  ws['A1'].z = YEN_FORMAT;
  ws['A2'].z = POUND_FORMAT;
  XLSX.utils.book_append_sheet(wb, ws, 'Money');
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

describe('the money codes a foreign file brings', () => {
  for (const locale of ['en', 'de'] as const) {
    it(`come back out of an .xlsx the way they came, under the ${locale} interface`, () => {
      const engine = new WorkbookEngine(locale);
      engine.loadSheets(parseWorkbookBuffer(toBuffer(foreignFile()), 'money.xlsx'));
      const exported = buildXlsxBytes(engine, ['Money']);
      const styles = readZipEntry(exported, 'xl/styles.xml');
      // Whole yen stay whole: the file's own code travels, decimals and all.
      expect(styles).toContain(`formatCode="${YEN_FORMAT}"`);
      expect(styles).toContain(`formatCode="${POUND_FORMAT}"`);

      // The file brings its money home a second time: the same codes name the same moneys.
      const again = new WorkbookEngine(locale);
      again.loadSheets(parseWorkbookBuffer(toBuffer(exported), 'again.xlsx'));
      const sheet = again.getSheets()[0];
      expect(sheet.styles['0:0']).toMatchObject({
        numFmt: 'currency',
        currencyCode: 'JPY',
        formatCode: YEN_FORMAT,
      });
      expect(sheet.styles['1:0']).toMatchObject({
        numFmt: 'currency',
        currencyCode: 'GBP',
        formatCode: POUND_FORMAT,
      });
      expect(again.cellDisplay(0, 0, 0)).toBe('¥1,235');
      expect(again.cellDisplay(0, 1, 0)).toContain(locale === 'en' ? '£99.50' : '99,50');
      engine.destroy();
      again.destroy();
    });
  }
});

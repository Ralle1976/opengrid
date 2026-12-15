import type { WorkbookEngine } from '../workbookEngine';
import { rewritePackage } from './xlsxFeatures';

/**
 * The sheet protection of the sheets as an .xlsx spells it: a sheetProtection
 * element in the worksheet part. The library writes none of them, so the package
 * is opened, the worksheet parts are rewritten and the package is closed again.
 */
export function injectXlsxProtection(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  if (!sheets.some((sheet) => sheet.protection?.enabled)) return bytes;

  return rewritePackage(bytes, (part, write) => {
    let written = 0;
    sheets.forEach((sheet) => {
      if (!sheet.protection?.enabled) return;
      const protectionXml = buildProtectionXml(sheet);
      const entry = part(`xl/worksheets/sheet${sheet.id}.xml`);
      if (!entry?.content) return;
      const xml = new TextDecoder().decode(entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content));
      const patched = insertProtectionXml(xml, protectionXml);
      if (patched === xml) return;
      write(entry, patched);
      written++;
    });
    return written > 0;
  });
}

function buildProtectionXml(_sheet: { protection?: { enabled: boolean } }): string {
  // Simple protection - all cells locked by default
  return '<sheetProtection sheet="1" objects="1" scenarios="1"/>';
}

function insertProtectionXml(xml: string, protectionXml: string): string {
  // Remove any existing sheetProtection
  const cleaned = xml.replace(/<sheetProtection\b[^>]*\/>|<sheetProtection\b[^>]*>[\s\S]*?<\/sheetProtection>/, '');
  // Insert before the closing worksheet tag
  const endIndex = cleaned.indexOf('</worksheet>');
  if (endIndex === -1) return xml;
  return cleaned.slice(0, endIndex) + protectionXml + cleaned.slice(endIndex);
}
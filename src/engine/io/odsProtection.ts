import type { WorkbookEngine } from '../workbookEngine';
import { editOdsTables, rewriteOdsContent, withXmlAttr } from './odsContent';
import { getXmlAttr } from './xml';

/**
 * The sheet protection of the sheets as an .ods spells it: a table:protected
 * attribute on the table element. The library writes none of them, so the
 * package is opened, the table elements are rewritten and the package is
 * closed again.
 */
export function injectOdsProtection(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  if (!sheets.some((sheet) => sheet.protection?.enabled)) return bytes;

  return rewriteOdsContent(bytes, (xml) =>
    editOdsTables(xml, (index, attrs, body) => {
      if (!sheets[index]?.protection?.enabled) return null;
      return `<table:table${withXmlAttr(attrs, 'table:protected', 'true')}>${body}</table:table>`;
    })
  );
}

/**
 * Parses the protection state from a table element's attributes.
 * Returns true if the sheet is protected, false otherwise.
 */
export function parseOdsProtection(attrs: string): boolean {
  return getXmlAttr(attrs, 'table:protected') === 'true';
}

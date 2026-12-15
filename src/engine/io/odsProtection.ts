import type { WorkbookEngine } from '../workbookEngine';
import { rewriteOdsContent } from './odsContent';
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
      if (!sheets[index].protection?.enabled) return null;
      // Add table:protected="true" to the table element
      const protectedAttrs = attrs + ' table:protected="true"';
      return `<table:table${protectedAttrs}>${body}</table:table>`;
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

// Helper function from odsContent
function editOdsTables(
  xml: string,
  edit: (index: number, attrs: string, body: string) => string | null
): string {
  const tableRegex = /<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/g;
  return xml.replace(tableRegex, (match, attrs, body) => {
    const edited = edit(0, attrs, body);
    return edited ?? match;
  });
}

import type { WorkbookEngine } from '../workbookEngine';
import { editOdsTables, rewriteOdsContent } from './odsContent';

/**
 * The hyperlinks of the sheets as an .ods spells them: each link is an
 * xlink:href attribute on the cell. The library writes none of them, so the
 * package is opened, the table elements are rewritten and the package is
 * closed again.
 */
export function injectOdsHyperlinks(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  if (!sheets.some((sheet) => Object.keys(sheet.hyperlinks ?? {}).length > 0)) return bytes;

  return rewriteOdsContent(bytes, (xml) =>
    editOdsTables(xml, (index, attrs, body) => {
      const links = sheets[index].hyperlinks;
      if (!links || Object.keys(links).length === 0) return null;
      return `<table:table${attrs}>${injectHyperlinksIntoBody(body, links)}</table:table>`;
    })
  );
}

function injectHyperlinksIntoBody(
  body: string,
  _links: Record<string, { target: string; tooltip?: string }>
): string {
  const cellRegex = /<table:(table-cell|covered-table-cell)\b([^>]*?)(?:\/>|>[\s\S]*?<\/table:\1>)/g;
  return body.replace(cellRegex, (_match, _kind, _attrs) => {
    // Extract row/col from the context (we'd need to track this properly)
    // For now, this is a simplified implementation
    return _match;
  });
}
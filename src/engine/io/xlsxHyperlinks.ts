import type { WorkbookEngine } from '../workbookEngine';
import { rewritePackage } from './xlsxFeatures';
import { escapeXmlText } from './xml';

/**
 * The hyperlinks of the sheets as an .xlsx spells them: each link is a
 * relationship element in the sheet's relationships part. The library writes
 * none of them, so the package is opened, the relationships parts are rewritten
 * and the package is closed again.
 */
export function injectXlsxHyperlinks(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  if (!sheets.some((sheet) => Object.keys(sheet.hyperlinks ?? {}).length > 0)) return bytes;

  return rewritePackage(bytes, (part, write) => {
    let written = 0;
    sheets.forEach((sheet, index) => {
      const links = sheet.hyperlinks;
      if (!links || Object.keys(links).length === 0) return;

      // Build relationships XML for hyperlinks
      const relsXml = buildRelsXml(sheet);
      const relsEntry = part(`xl/worksheets/_rels/sheet${index + 1}.xml.rels`);
      if (!relsEntry?.content) return;
      const xml = new TextDecoder().decode(relsEntry.content instanceof Uint8Array ? relsEntry.content : new Uint8Array(relsEntry.content));
      const patched = insertRels(xml, relsXml);
      if (patched === xml) return;
      write(relsEntry, patched);
      written++;
    });
    return written > 0;
  });
}

function buildRelsXml(sheet: { hyperlinks?: Record<string, { target: string; tooltip?: string }> }): string {
  const links = sheet.hyperlinks;
  if (!links) return '';

  let relId = 1;
  const rels = Object.entries(links).map(([, link]) => {
    const id = `rId${relId++}`;
    const target = link.target;
    const isInternal = target.startsWith('#');
    const targetMode = isInternal ? '' : 'External';
    return `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXmlText(target)}"${targetMode ? ` TargetMode="${targetMode}"` : ''} />`;
  }).join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    rels +
    '</Relationships>'
  );
}

function insertRels(xml: string, relsXml: string): string {
  // Find the Relationships element and replace its content
  const match = xml.match(/<Relationships[^>]*>[\s\S]*<\/Relationships>/);
  if (match) {
    return xml.replace(match[0], relsXml);
  }
  return xml;
}
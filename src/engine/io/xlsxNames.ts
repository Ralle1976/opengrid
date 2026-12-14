import type { WorkbookEngine } from '../workbookEngine';
import { fileNames, fileSheets } from './fileNames';
import { rewritePackage } from './xlsxFeatures';
import { escapeXmlText } from './xml';
import { inspectFormula } from './formulaSafety';

// What the schema of the workbook part keeps behind the names; a block of names goes in front of the first of them.
const BEHIND_THE_NAMES = /<(?:calcPr|oleSize|customWorkbookViews|pivotCaches|smartTagTypes|extLst)\b/;

const decode = (content: ArrayBuffer | Uint8Array): string =>
  new TextDecoder().decode(content instanceof Uint8Array ? content : new Uint8Array(content));

/**
 * Puts the names into the workbook part of an .xlsx, behind the sheets: a name of one
 * sheet by the place of its sheet. The block is written by hand, for the library writes a
 * comment the way it came, and a quote in it would tear the part open for every reader. The
 * names the file does not carry go to `keptOut`.
 * A name whose expression would make another program act is not written: a cell that reads
 * it would be armed again, so the name is dropped and its name goes to `keptOut`.
 */
export function injectXlsxNames(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine,
  sheetNames: string[],
  keptOut: string[] = []
): Uint8Array<ArrayBuffer> {
  const names = fileNames(engine, fileSheets(sheetNames).renames, keptOut);
  if (names.length === 0) return bytes;
  const safeNames = names.filter((entry) => {
    const verdict = inspectFormula(entry.expression);
    if (!verdict.safe) {
      keptOut.push(entry.name);
      return false;
    }
    return true;
  });
  if (safeNames.length === 0) return bytes;
  const entries = safeNames
    .map((entry) => {
      const scope = entry.sheetIndex === undefined ? '' : ` localSheetId="${entry.sheetIndex}"`;
      const comment = entry.comment ? ` comment="${escapeXmlText(entry.comment)}"` : '';
      return `<definedName name="${escapeXmlText(entry.name)}"${scope}${comment}>${escapeXmlText(entry.expression.slice(1))}</definedName>`;
    })
    .join('');

  return rewritePackage(bytes, (part, write) => {
    const workbook = part('xl/workbook.xml');
    if (!workbook?.content) return false;
    const xml = decode(workbook.content);
    // The library writes a block of its own for the name it keeps for a filter, and the schema allows one.
    const close = xml.indexOf('</definedNames>');
    const behind = xml.search(BEHIND_THE_NAMES);
    const at = close === -1 ? (behind === -1 ? xml.lastIndexOf('</workbook>') : behind) : close;
    if (at === -1) return false;
    write(workbook, `${xml.slice(0, at)}${close === -1 ? `<definedNames>${entries}</definedNames>` : entries}${xml.slice(at)}`);
    return true;
  });
}

import type { WorkbookEngine } from '../workbookEngine';
import { listComments, NOTE_AUTHOR } from '../comments';
import { editOdsTables, rewriteOdsContent } from './odsContent';
import { escapeXmlText } from './xml';

/**
 * Puts the author of every note into the .ods and closes the box of it. The library
 * writes a note as an annotation of its text alone: the author it was given never
 * reaches the file, and the box comes out as always visible where the grid shows a
 * marker. The annotations of a table stand in the order of its cells, so the notes of
 * a sheet, read row by row, line up with them one to one.
 */
export function injectOdsComments(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  if (!sheets.some((sheet) => Object.keys(sheet.comments ?? {}).length > 0)) return bytes;
  return rewriteOdsContent(bytes, (xml) =>
    editOdsTables(xml, (index, attrs, body) => {
      const notes = listComments(sheets[index]);
      let seen = 0;
      const annotated = body.replace(/<office:annotation\b[^>]*>/g, () => {
        const author = notes[seen++]?.author ?? NOTE_AUTHOR;
        return `<office:annotation><dc:creator>${escapeXmlText(author)}</dc:creator>`;
      });
      return seen > 0 ? `<table:table${attrs}>${annotated}</table:table>` : null;
    })
  );
}

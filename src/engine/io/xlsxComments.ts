import type { WorkbookEngine } from '../workbookEngine';
import { listComments, NOTE_AUTHOR } from '../comments';
import { rewritePackage } from './xlsxFeatures';
import { escapeXmlText } from './xml';

/**
 * The comments of the sheets as an .xlsx spells them: each note is an annotation
 * element in the comments part, with its author and text. The library writes none
 * of them, so the package is opened, the comments parts are rewritten and the
 * package is closed again.
 */
export function injectXlsxComments(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  if (!sheets.some((sheet) => Object.keys(sheet.comments ?? {}).length > 0)) return bytes;

  return rewritePackage(bytes, (part, write) => {
    let written = 0;
    sheets.forEach((sheet) => {
      const notes = listComments(sheet);
      if (notes.length === 0) return;
      // Build the comments XML for this sheet
      const commentsXml = buildCommentsXml(notes);
      const entry = part(`xl/comments${sheet.id}.xml`);
      if (!entry?.content) return;
      const xml = new TextDecoder().decode(entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content));
      // Replace the entire comments part with our generated one
      const patched = commentsXml;
      if (patched === xml) return;
      write(entry, patched);
      written++;
    });
    return written > 0;
  });
}

function buildCommentsXml(notes: { row: number; col: number; text: string; author?: string }[]): string {
  const authors = new Map<string, number>();
  let authorCount = 0;

  function getAuthorId(author: string): number {
    if (!authors.has(author)) {
      authors.set(author, authorCount++);
    }
    return authors.get(author)!;
  }

  const authorList = Array.from(authors.keys()).map((name) => `<author>${escapeXmlText(name)}</author>`).join('');

  const commentList = notes.map((note) => {
    const cellRef = `${colIndexToLabel(note.col)}${note.row + 1}`;
    const authorId = getAuthorId(note.author ?? NOTE_AUTHOR);
    return (
      `<comment ref="${cellRef}" authorId="${authorId}">` +
      `<text><r><t>${escapeXmlText(note.text)}</t></r></text>` +
      '</comment>'
    );
  }).join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<comments xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    (authorList ? `<authors>${authorList}</authors>` : '') +
    `<commentList>${commentList}</commentList>` +
    '</comments>'
  );
}

function colIndexToLabel(col: number): string {
  let label = '';
  while (col >= 0) {
    label = String.fromCharCode(65 + (col % 26)) + label;
    col = Math.floor(col / 26) - 1;
  }
  return label;
}
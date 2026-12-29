import * as XLSX from 'xlsx';
import type { MergeRect } from '../../types/grid';
import type { WorkbookEngine } from '../workbookEngine';
import { ODS_TABLE } from './odsContent';
import { getXmlAttr } from './xml';

/**
 * Writes the merged blocks of every sheet into content.xml: the anchor cell carries the
 * two span counts and the covered positions become `covered-table-cell` placeholders —
 * the same elements LibreOffice writes, so merged blocks survive the round trip. A sheet
 * without merges keeps its rows untouched, and a file that resists the rewrite keeps its bytes.
 */
export function injectOdsMerges(
  odsBytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  try {
    const cfb = XLSX.CFB.read(odsBytes, { type: 'array' });
    const entry = XLSX.CFB.find(cfb, 'content.xml');
    if (!entry?.content) return odsBytes;

    let xml = new TextDecoder().decode(
      entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content)
    );

    const sheetsMeta = engine.getSheets();
    let sheetIdx = 0;
    let changed = false;
    xml = xml.replace(ODS_TABLE, (full, tAttrs, tBody?: string) => {
      const meta = sheetsMeta[sheetIdx++];
      if (!meta || meta.merges.length === 0) return full;
      const rebuilt = rebuildTableBody(tBody ?? '', meta.merges);
      if (rebuilt === (tBody ?? '')) return full;
      changed = true;
      return `<table:table${String(tAttrs)}>${rebuilt}</table:table>`;
    });
    if (!changed) return odsBytes;

    const encoded = new TextEncoder().encode(xml);
    entry.content = encoded;
    entry.size = encoded.length;
    const written = XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip' });
    return new Uint8Array(written);
  } catch {
    return odsBytes;
  }
}

/** The columns the block covers in a row: every column of the band but the anchor's own. */
const coveredColumns = (rect: MergeRect, r: number): number[] => {
  const cols: number[] = [];
  const from = rect.minRow === r ? rect.minCol + 1 : rect.minCol;
  for (let c = from; c <= rect.maxCol; c++) cols.push(c);
  return cols;
};

/** Rebuilds the rows the blocks touch; rows without a block pass through untouched. */
function rebuildTableBody(tBody: string, merges: MergeRect[]): string {
  const rowsByIndex = new Map<number, MergeRect[]>();
  for (const rect of merges) {
    for (let r = rect.minRow; r <= rect.maxRow; r++) {
      const list = rowsByIndex.get(r) ?? [];
      list.push(rect);
      rowsByIndex.set(r, list);
    }
  }

  const maxMergeRow = Math.max(-1, ...rowsByIndex.keys());
  const rowRe = /<table:table-row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-row>)/g;
  let rowIdx = 0;
  const rebuilt = tBody.replace(rowRe, (rowFull: string, rAttrs: string, rBody?: string) => {
    const rRepeat = Number(getXmlAttr(rAttrs, 'table:number-rows-repeated') ?? '1') || 1;
    const r = rowIdx;
    rowIdx += rRepeat;
    const scanEnd = Math.min(r + rRepeat, maxMergeRow + 1);
    let touches = false;
    for (let rr = r; rr < scanEnd && !touches; rr++) touches = rowsByIndex.has(rr);
    if (!touches) return rowFull;
    if (rRepeat === 1) return rebuildRow(rAttrs, rBody ?? '', r, rowsByIndex.get(r)!);
    // Inside a repeated band the touched rows become explicit and the rest stays one band:
    // splitting only what carries a block keeps the column alignment of the rows after it.
    let out = '';
    let at = r;
    for (let rr = r; rr < scanEnd; rr++) {
      const bandRects = rowsByIndex.get(rr);
      if (!bandRects) continue;
      if (rr > at) out += `<table:table-row table:number-rows-repeated="${rr - at}"/>`;
      out += synthesizedRow(rr, bandRects);
      at = rr + 1;
    }
    const rest = r + rRepeat - at;
    if (rest > 0) out += `<table:table-row table:number-rows-repeated="${rest}"/>`;
    return out;
  });

  // A block that reaches past the file's last row still needs its covered rows in the file.
  const missing = [...rowsByIndex.keys()].filter((r) => r >= rowIdx).sort((a, b) => a - b);
  if (missing.length === 0) return rebuilt;
  let tail = '';
  let at = rowIdx;
  for (const r of missing) {
    if (r > at) tail += `<table:table-row table:number-rows-repeated="${r - at}"/>`;
    tail += synthesizedRow(r, rowsByIndex.get(r)!);
    at = r + 1;
  }
  return `${rebuilt}${tail}`;
}

/** A row the value writer left out: filler up to the block, then the anchor or its covered band. */
function synthesizedRow(r: number, rects: MergeRect[]): string {
  const parts: string[] = [];
  let at = 0;
  const anchor = rects.find((rect) => rect.minRow === r);
  for (const rect of [...rects].sort((a, b) => a.minCol - b.minCol)) {
    if (rect.minCol > at) {
      parts.push(`<table:table-cell table:number-columns-repeated="${rect.minCol - at}"/>`);
    }
    const w = rect.maxCol - rect.minCol + 1;
    if (anchor && anchor.minCol === rect.minCol) {
      const h = rect.maxRow - rect.minRow + 1;
      parts.push(
        `<table:table-cell table:number-columns-spanned="${w}" table:number-rows-spanned="${h}"/>`
      );
      if (w > 1) {
        parts.push(`<table:covered-table-cell table:number-columns-repeated="${w - 1}"/>`);
      }
    } else {
      parts.push(`<table:covered-table-cell table:number-columns-repeated="${w}"/>`);
    }
    at = rect.maxCol + 1;
  }
  return `<table:table-row>${parts.join('')}</table:table-row>`;
}

/**
 * Rebuilds one row: cells expand to one per column, covered positions become covered
 * placeholders, the anchor gains the span counts. Positions outside the blocks keep the
 * cells the row already had, so styles and values travel with them.
 */
function rebuildRow(rAttrs: string, rBody: string, r: number, rects: MergeRect[]): string {
  const covered = new Set<number>();
  const anchors = new Map<number, MergeRect>();
  for (const rect of rects) {
    if (rect.minRow === r) anchors.set(rect.minCol, rect);
    for (const c of coveredColumns(rect, r)) covered.add(c);
  }

  // The row's cells, expanded to one entry per column; repeats carry one shared element.
  const slots = new Map<number, string>();
  let colIdx = 0;
  const cellRe = /<table:(table-cell|covered-table-cell)\b([^>]*?)(\/>|>[\s\S]*?<\/table:\1>)/g;
  let m: RegExpExecArray | null;
  while ((m = cellRe.exec(rBody)) !== null) {
    const kind = m[1];
    const attrs = String(m[2]);
    const open = String(m[3]);
    const repeat = Number(getXmlAttr(attrs, 'table:number-columns-repeated') ?? '1') || 1;
    if (repeat > 512) {
      colIdx += repeat;
      continue;
    }
    const bare = attrs.replace(/\s*table:number-columns-repeated="[^"]*"/g, '');
    const element = `<table:${kind}${bare}${open}`;
    for (let i = 0; i < repeat; i++) {
      slots.set(colIdx + i, element);
    }
    colIdx += repeat;
  }

  const lastNeeded = Math.max(colIdx - 1, ...rects.map((rect) => rect.maxCol));
  const parts: string[] = [];
  for (let c = 0; c <= lastNeeded; c++) {
    if (covered.has(c)) {
      const style = getXmlAttr(slots.get(c) ?? '', 'table:style-name');
      parts.push(style ? `<table:covered-table-cell table:style-name="${style}"/>` : '<table:covered-table-cell/>');
    } else if (anchors.has(c)) {
      const rect = anchors.get(c)!;
      const w = rect.maxCol - rect.minCol + 1;
      const h = rect.maxRow - rect.minRow + 1;
      const base = slots.get(c) ?? '<table:table-cell/>';
      const withSpans = base.replace(
        /(<table:table-cell\b[^>]*?)(\/?>)/,
        (_whole, head: string, tail: string) =>
          `${head} table:number-columns-spanned="${w}" table:number-rows-spanned="${h}"${tail}`
      );
      parts.push(withSpans);
    } else if (slots.has(c)) {
      parts.push(slots.get(c)!);
    } else {
      parts.push('<table:table-cell/>');
    }
  }
  return `<table:table-row${rAttrs}>${parts.join('')}</table:table-row>`;
}

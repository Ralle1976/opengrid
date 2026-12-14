/**
 * The sheet part of an .xlsx: every cell that wears a style names the entry of the styles
 * part that shows it. The cells themselves the library writes; a cell that only wears a
 * style gets one before the file is written, so that its colour has a place to go.
 */

/** One cell of a sheet and the style it wears. */
export interface StyledCell {
  /** The reference the file names the cell by, such as `B7`. */
  ref: string;
  /** The number of the style entry in the file's styles part. */
  index: number;
}

const REF_ATTR = /r="([A-Z]+[0-9]+)"/;
const CELL_OPEN = /<c\b([^>]*?)(\/?)>/g;

/**
 * Points the cells that wear a style at the entry that shows it. The number the library
 * wrote is replaced; a cell without a style keeps what it had.
 */
export function patchSheetCells(xml: string, cells: StyledCell[]): string {
  if (cells.length === 0) return xml;
  const wanted = new Map(cells.map((cell) => [cell.ref, cell.index]));
  return xml.replace(CELL_OPEN, (full, attrs: string, slash: string) => {
    const ref = REF_ATTR.exec(attrs)?.[1];
    if (!ref) return full;
    const index = wanted.get(ref);
    if (index === undefined) return full;
    const nextAttrs = attrs.replace(/\ss="\d+"/, '');
    return `<c${nextAttrs} s="${index}"${slash}>`;
  });
}

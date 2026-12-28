import * as XLSX from 'xlsx';
import type {
  AutoFilter,
  CellBorders,
  CellStyle,
  ConditionalFormatRule,
  MergeRect,
  NumberFormat,
} from '../../types/grid';
import type { SheetChart } from '../../types/chart';
import type { SheetProtection, ValidationRule } from '../../types/grid';
import { styleKey } from '../address';
import { currencyCodeFromSymbol, isCurrencyCode } from '../currency';
import { MAX_ROW_HEIGHT, MIN_ROW_HEIGHT } from '../gridDefaults';
import { MAX_CELLS, MAX_COLUMNS, MAX_ROWS } from '../limits';
import { ImportError } from './errors';
import { getXmlAttr, odfLengthToPx, parseOdfRepeat, rgbFromOdfColor } from './xml';
import type { OdsFreezeBand } from './odsSettings';

export interface OdsSheetExtras {
  styles: Record<string, CellStyle>;
  colWidths: Record<number, number>;
  /** The heights a row style of the package declares; a row that names none keeps the default. */
  rowHeights?: Record<number, number>;
  /** The frozen band the package's settings.xml carries; set beside the content's read. */
  freeze?: OdsFreezeBand;
  /** The merged blocks the anchor cells' span counts declare. */
  merges?: MergeRect[];
  /** The auto-filter the table declares; set beside the content's read. */
  filter?: AutoFilter;
  /** The conditional formatting rules the table declares. */
  conditionalFormats?: ConditionalFormatRule[];
  /** The charts the table declares. */
  charts?: SheetChart[];
  /** The rows hidden by hand; set beside the content's read. */
  hiddenRows?: number[];
  /** The columns hidden by hand; set beside the content's read. */
  hiddenCols?: number[];
  /** The validation rules the table declares; read from the content by hand. */
  validations?: ValidationRule[];
  /** The comments the table declares; read from the content by hand. */
  comments?: Record<string, any>;
  /** The hyperlinks the table declares; read from the content by hand. */
  hyperlinks?: Record<string, any>;
  /** Set when the table is locked; read from the content by hand. */
  protection?: SheetProtection;
  /** Sheet visibility read from table style (`table:display="false"`). */
  hidden?: 'hidden' | 'veryHidden';
}

export function parseOdsContentXml(buffer: ArrayBuffer): Map<string, OdsSheetExtras> {
  const result = new Map<string, OdsSheetExtras>();
  try {
    const cfb = XLSX.CFB.read(new Uint8Array(buffer), { type: 'array' });
    const entry = XLSX.CFB.find(cfb, 'content.xml');
    if (!entry?.content) return result;
    const xml = new TextDecoder().decode(
      entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content)
    );

    const dataStyleToFmt = new Map<string, NumberFormat>();
    const dataStyleToCode = new Map<string, string>();
    const dataStyleToDecimals = new Map<string, 0 | 2>();
    const dataStyleRe = /<number:(currency|percentage|number|scientific-number|date|time)-style\b([^>]*)>([\s\S]*?)<\/number:\1-style>/g;
    let dsMatch: RegExpExecArray | null;
    while ((dsMatch = dataStyleRe.exec(xml)) !== null) {
      const kind = dsMatch[1];
      const body = dsMatch[3] ?? '';
      const name = getXmlAttr(dsMatch[2], 'style:name');
      if (!name) continue;
      if (kind === 'date') {
        // A date style that names the hours holds a moment of the day, not a day alone.
        dataStyleToFmt.set(name, /<number:hours\b/.test(body) ? 'datetime' : 'date');
        continue;
      }
      dataStyleToFmt.set(
        name,
        kind === 'currency'
          ? 'currency'
          : kind === 'percentage'
            ? 'percent'
            : kind === 'time'
              ? 'time'
              : kind === 'scientific-number'
                ? 'scientific'
                : 'number'
      );
      if (kind === 'number') {
        // The ledger format is a number style that pads its sum with a fill character.
        if (/<number:text[^>]*>[^<]*\* ?</.test(body)) dataStyleToFmt.set(name, 'accounting');
        const dp = /number:decimal-places="(\d+)"/.exec(body)?.[1];
        if (dp === '0') dataStyleToDecimals.set(name, 0);
      }
      if (kind === 'currency') {
        // The symbol the style writes the money with names the code where the cell says none.
        const symbol = /<number:currency-symbol[^>]*>([^<]*)</.exec(body)?.[1]?.trim();
        const code = symbol ? currencyCodeFromSymbol(symbol) : undefined;
        if (code) dataStyleToCode.set(name, code);
      }
    }

    const colWidthByStyle = new Map<string, number>();
    const rowHeightByStyle = new Map<string, number>();
    const cellStyleByName = new Map<string, CellStyle>();
    const hiddenTableStyles = new Set<string>();
    const styleBlockRe = /<style:style\b([^>]*?)(?:\/>|>([\s\S]*?)<\/style:style>)/g;
    let stMatch: RegExpExecArray | null;
    while ((stMatch = styleBlockRe.exec(xml)) !== null) {
      const attrs = stMatch[1];
      const body = stMatch[2] ?? '';
      const name = getXmlAttr(attrs, 'style:name');
      const family = getXmlAttr(attrs, 'style:family');
      if (!name || !family) continue;

      if (family === 'table-column') {
        const colProps = body.match(/<style:table-column-properties\b([^>]*?)\/?>/);
        const px = colProps ? odfLengthToPx(getXmlAttr(colProps[1], 'style:column-width')) : undefined;
        if (px !== undefined) {
          colWidthByStyle.set(name, px);
        }
      } else if (family === 'table-row') {
        const rowProps = body.match(/<style:table-row-properties\b([^>]*?)\/?>/);
        const px = rowProps
          ? odfLengthToPx(getXmlAttr(rowProps[1], 'style:row-height'), MIN_ROW_HEIGHT, MAX_ROW_HEIGHT)
          : undefined;
        if (px !== undefined) {
          rowHeightByStyle.set(name, px);
        }
      } else if (family === 'table-cell') {
        const style: CellStyle = {};
        const dataStyleName = getXmlAttr(attrs, 'style:data-style-name');
        if (dataStyleName && dataStyleToFmt.has(dataStyleName)) {
          style.numFmt = dataStyleToFmt.get(dataStyleName);
          const dec = dataStyleToDecimals.get(dataStyleName);
          if (dec !== undefined && style.numFmt === 'number') style.decimals = dec;
          // The data style's symbol names the money; ¥ alone would guess between yen and yuan.
          const code = dataStyleToCode.get(dataStyleName);
          if (code && style.numFmt === 'currency') style.currencyCode = code;
        }
        const textProps = body.match(/<style:text-properties\b([^>]*)\/?>/);
        if (textProps) {
          if (getXmlAttr(textProps[1], 'fo:font-weight') === 'bold') style.bold = true;
          if (getXmlAttr(textProps[1], 'fo:font-style') === 'italic') style.italic = true;
          // A line is off when the file says so, and on when it names how it is drawn.
          const underline = getXmlAttr(textProps[1], 'style:text-underline-style');
          if (underline && underline !== 'none') style.underline = true;
          const lineThrough = getXmlAttr(textProps[1], 'style:text-line-through-style');
          if (lineThrough && lineThrough !== 'none') style.strike = true;
          style.fontColor = rgbFromOdfColor(getXmlAttr(textProps[1], 'fo:color'));
          // LibreOffice keeps the wrap switch in the text properties, next to the colour.
          if (getXmlAttr(textProps[1], 'fo:wrap-option') === 'wrap') style.wrap = true;
        }
        const paraProps = body.match(/<style:paragraph-properties\b([^>]*)\/?>/);
        if (paraProps) {
          const align = getXmlAttr(paraProps[1], 'fo:text-align');
          if (align === 'start' || align === 'left') style.align = 'left';
          else if (align === 'center') style.align = 'center';
          else if (align === 'end' || align === 'right') style.align = 'right';
          const valign = getXmlAttr(paraProps[1], 'style:vertical-align');
          if (valign === 'top' || valign === 'middle' || valign === 'bottom') style.valign = valign;
        }
        const cellProps = body.match(/<style:table-cell-properties\b([^>]*)\/?>/);
        if (cellProps) {
          style.fillColor = rgbFromOdfColor(getXmlAttr(cellProps[1], 'fo:background-color'));
          // A cell the style leaves open takes a value on a protected sheet; every other stays locked.
          if (getXmlAttr(cellProps[1], 'style:cell-protect') === 'none') style.locked = false;
          // Other producers may park the wrap switch on the cell instead of the text.
          if (getXmlAttr(cellProps[1], 'fo:wrap-option') === 'wrap') style.wrap = true;
          applyOdfBorders(style, cellProps[1]);
        }
        if (Object.keys(style).length > 0) {
          cellStyleByName.set(name, style);
        }
      } else if (family === 'table') {
        const tableProps = body.match(/<style:table-properties\b([^>]*?)\/?>/);
        if (tableProps && getXmlAttr(tableProps[1], 'table:display') === 'false') {
          hiddenTableStyles.add(name);
        }
      }
    }

    const tableRe = /<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tableRe.exec(xml)) !== null) {
      const sheetName = getXmlAttr(tMatch[1], 'table:name');
      if (!sheetName) continue;
      const tableStyleName = getXmlAttr(tMatch[1], 'table:style-name');
      const hidden = tableStyleName && hiddenTableStyles.has(tableStyleName) ? 'hidden' : undefined;
      const tableBody = tMatch[2];
      const colWidths: Record<number, number> = {};
      const rowHeights: Record<number, number> = {};
      const styles: Record<string, CellStyle> = {};
      const merges: MergeRect[] = [];

      // Column widths
      let colCursor = 0;
      const colRe = /<table:table-column\b([^>]*?)\/?>/g;
      let colMatch: RegExpExecArray | null;
      while ((colMatch = colRe.exec(tableBody)) !== null) {
        if (colCursor >= MAX_COLUMNS) break;
        const cAttrs = colMatch[1];
        const repeat = Math.min(
          parseOdfRepeat(getXmlAttr(cAttrs, 'table:number-columns-repeated')),
          MAX_COLUMNS - colCursor
        );
        const sName = getXmlAttr(cAttrs, 'table:style-name');
        const px = sName ? colWidthByStyle.get(sName) : undefined;
        if (px !== undefined) {
          for (let i = 0; i < repeat; i++) {
            colWidths[colCursor + i] = px;
          }
        }
        colCursor += repeat;
      }

      // Row/cell styles. A row may stand on its own or wrap its cells; a run of equal empty
      // rows travels as one element that closes itself.
      let rowCursor = 0;
      let styledCells = 0;
      const rowRe = /<table:table-row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-row>)/g;
      let rMatch: RegExpExecArray | null;
      while ((rMatch = rowRe.exec(tableBody)) !== null) {
        if (rowCursor >= MAX_ROWS) break;
        const rRepeat = parseOdfRepeat(getXmlAttr(rMatch[1], 'table:number-rows-repeated'));
        const rowSpan = Math.min(rRepeat, MAX_ROWS - rowCursor);
        const rowStyleName = getXmlAttr(rMatch[1], 'table:style-name');
        const rowPx = rowStyleName ? rowHeightByStyle.get(rowStyleName) : undefined;
        if (rowPx !== undefined && rRepeat <= 1000) {
          for (let i = 0; i < rowSpan; i++) rowHeights[rowCursor + i] = rowPx;
        }
        if (rRepeat > 1000) {
          rowCursor += rRepeat;
          continue;
        }
        const rowBody = rMatch[2] ?? '';
        const rowCellStyles: Array<{ col: number; style: CellStyle }> = [];
        let cellCol = 0;
        const rowSpans: MergeRect[] = [];
        const cellRe = /<table:(?:table-cell|covered-table-cell)\b([^>]*)(?:\/>|>[\s\S]*?<\/table:(?:table-cell|covered-table-cell)>)/g;
        let cMatch: RegExpExecArray | null;
        while ((cMatch = cellRe.exec(rowBody)) !== null) {
          if (cellCol >= MAX_COLUMNS) break;
          const cAttrs = cMatch[1];
          const cRepeat = parseOdfRepeat(getXmlAttr(cAttrs, 'table:number-columns-repeated'));
          if (cRepeat > 512) {
            cellCol += cRepeat;
            continue;
          }
          const colSpan = Math.min(cRepeat, MAX_COLUMNS - cellCol);
          const spanCols = getXmlAttr(cAttrs, 'table:number-columns-spanned');
          const spanRows = getXmlAttr(cAttrs, 'table:number-rows-spanned');
          if (spanCols && spanRows) {
            const w = Number(spanCols);
            const h = Number(spanRows);
            if (Number.isFinite(w) && Number.isFinite(h) && w >= 1 && h >= 1 && w * h >= 2) {
              rowSpans.push({
                minRow: rowCursor,
                maxRow: rowCursor + h - 1,
                minCol: cellCol,
                maxCol: cellCol + w - 1,
              });
            }
          }
          const styleName = getXmlAttr(cAttrs, 'table:style-name');
          const valueType = getXmlAttr(cAttrs, 'office:value-type');
          const resolved: CellStyle = styleName ? { ...(cellStyleByName.get(styleName) ?? {}) } : {};
          if (!resolved.numFmt) {
            if (valueType === 'currency') resolved.numFmt = 'currency';
            else if (valueType === 'percentage') resolved.numFmt = 'percent';
            else if (valueType === 'time') {
              // A file that names no data style still says that the cell holds a time.
              resolved.numFmt = 'time';
            } else if (valueType === 'date') {
              // A file that names no data style still says that the cell holds a day.
              const day = getXmlAttr(cAttrs, 'office:date-value') ?? '';
              resolved.numFmt = day.includes('T') ? 'datetime' : 'date';
            }
          }
          if (valueType === 'currency') {
            // The cell names its money itself; that name outranks what its data style shows.
            const attrCode = getXmlAttr(cAttrs, 'office:currency');
            if (attrCode && isCurrencyCode(attrCode.toUpperCase())) resolved.currencyCode = attrCode.toUpperCase();
          }
          if (Object.keys(resolved).length > 0) {
            for (let ci = 0; ci < colSpan; ci++) {
              rowCellStyles.push({ col: cellCol + ci, style: resolved });
            }
          }
          cellCol += cRepeat;
        }

        if (rowCellStyles.length > 0 && styledCells + rowSpan * rowCellStyles.length > MAX_CELLS) {
          throw new ImportError(
            'limit',
            `Sheet "${sheetName}" has more than the ${MAX_CELLS} cells supported per sheet. The open workbook was not changed.`
          );
        }
        for (let ri = 0; ri < rowSpan; ri++) {
          for (const item of rowCellStyles) {
            styles[styleKey(rowCursor + ri, item.col)] = { ...item.style };
          }
          // The spans belong to the first row the element stands for; repeats are plain rows.
          if (ri === 0) merges.push(...rowSpans);
        }
        styledCells += rowSpan * rowCellStyles.length;
        rowCursor += rRepeat;
      }

      result.set(sheetName, { styles, colWidths, rowHeights, merges, ...(hidden ? { hidden } : {}) });
    }
  } catch (error) {
    if (error instanceof ImportError) throw error;
    // Non-fatal: fall back to SheetJS-parsed data if content.xml inspection fails
  }
  return result;
}

const LINE_STYLES = /(solid|double|dashed|dotted|groove|ridge|inset|outset)/;

/**
 * Reads the cell edges a foreign ODS cell style draws. `fo:border` paints all four edges at
 * once and each `fo:border-<edge>` repaints its own; 'none' and 'hidden' stay without edges.
 * A drawn edge without a readable colour keeps black.
 */
export function bordersFromOdfCellProps(props: string): CellBorders | undefined {
  const edgeColor = (value: string | undefined): string | undefined => {
    if (!value || !LINE_STYLES.test(value)) return undefined;
    const m = value.match(/#([0-9a-fA-F]{6})(?:[0-9a-fA-F]{2})?/);
    return m ? m[1].toUpperCase() : '000000';
  };
  const shorthand = edgeColor(getXmlAttr(props, 'fo:border'));
  const borders: CellBorders = {
    top: edgeColor(getXmlAttr(props, 'fo:border-top')) ?? shorthand,
    right: edgeColor(getXmlAttr(props, 'fo:border-right')) ?? shorthand,
    bottom: edgeColor(getXmlAttr(props, 'fo:border-bottom')) ?? shorthand,
    left: edgeColor(getXmlAttr(props, 'fo:border-left')) ?? shorthand,
  };
  const drawn = Object.values(borders).filter(Boolean);
  return drawn.length > 0 ? borders : undefined;
}

function applyOdfBorders(style: CellStyle, props: string): void {
  const borders = bordersFromOdfCellProps(props);
  if (borders) style.borders = borders;
}

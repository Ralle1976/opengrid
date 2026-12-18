import type { BorderMode } from '../engine/borders';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type {
  CellRange,
  CellStyle,
  HorizontalAlign,
  NumberFormat,
  SheetMeta,
} from '../types/grid';

interface StyleActionsOptions {
  engine: WorkbookEngine;
  activeSheetIndex: number;
  selection: CellRange;
  /** The look of the cell the cursor stands on; a toggle reads its next state from here. */
  activeStyle: CellStyle;
  commit: (next: SheetMeta[]) => SheetMeta[];
}

/**
 * The buttons that dress a range up: bold, italic, alignment, number format, colours, wrap
 * and borders. They act on the whole selection and leave the values alone, so they are kept
 * apart from the hooks that change what a cell holds.
 */
export function useStyleActions({
  engine,
  activeSheetIndex,
  selection,
  activeStyle,
  commit,
}: StyleActionsOptions) {
  return {
    handleToggleBold: () =>
      commit(engine.updateRangeStyle(activeSheetIndex, selection, { bold: !activeStyle.bold })),
    handleToggleItalic: () =>
      commit(engine.updateRangeStyle(activeSheetIndex, selection, { italic: !activeStyle.italic })),
    handleToggleUnderline: () =>
      commit(engine.updateRangeStyle(activeSheetIndex, selection, { underline: !activeStyle.underline })),
    handleToggleStrikethrough: () =>
      commit(engine.updateRangeStyle(activeSheetIndex, selection, { strike: !activeStyle.strike })),
    handleSetAlign: (align: HorizontalAlign) =>
      commit(engine.updateRangeStyle(activeSheetIndex, selection, { align })),
    // Picking a format again starts the money over: the styles merge by spread, so the code
    // of a foreign file would survive and keep a euro cell wearing yen.
    handleSetNumFmt: (numFmt: NumberFormat) =>
      commit(engine.updateRangeStyle(activeSheetIndex, selection, { numFmt, currencyCode: undefined, decimals: undefined })),
    // A null colour clears it, the way the palette's reset swatch hands it over.
    handleSetFontColor: (color: string | null) =>
      commit(engine.updateRangeStyle(activeSheetIndex, selection, { fontColor: color ?? undefined })),
    handleSetFillColor: (color: string | null) =>
      commit(engine.updateRangeStyle(activeSheetIndex, selection, { fillColor: color ?? undefined })),
    handleToggleWrap: () =>
      commit(engine.updateRangeStyle(activeSheetIndex, selection, { wrap: !activeStyle.wrap })),
    // Border buttons act on the whole selection; the engine works out which cell gets which edge.
    handleSetBorders: (mode: BorderMode) =>
      commit(engine.setRangeBorders(activeSheetIndex, selection, mode)),
  };
}

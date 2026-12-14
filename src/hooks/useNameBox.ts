import { parseRangeText } from '../engine/address';
import type { Messages } from '../i18n/messages';
import type { CellAddress, CellRange, SheetMeta } from '../types/grid';

/** Whether every cell of a range lies on the sheet as it is now. */
export function withinSheet(range: CellRange, sheet: Pick<SheetMeta, 'rows' | 'cols'> | undefined): boolean {
  return (
    sheet !== undefined &&
    range.start.row < sheet.rows &&
    range.end.row < sheet.rows &&
    range.start.col < sheet.cols &&
    range.end.col < sheet.cols
  );
}

interface NameBoxOptions {
  /** The sheet the address is read against; an address beyond it is refused. */
  sheet: SheetMeta | undefined;
  /** Writes an edit that is still open, so that leaving its cell does not throw it away. */
  commitOpenEdit: () => void;
  select: (active: CellAddress, range: CellRange) => void;
  show: (text: string) => void;
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string;
}

/**
 * The Name Box beside the formula bar: it shows where the cursor is, and it takes an
 * address or a range to go to.
 *
 * Text that names no cell of this sheet is refused instead of being bent to the nearest
 * cell, so a typo never moves the cursor somewhere the user did not ask for.
 */
export function useNameBox({ sheet, commitOpenEdit, select, show, t }: NameBoxOptions) {
  const jumpToAddress = (text: string) => {
    const range = parseRangeText(text);
    if (!range || !withinSheet(range, sheet)) {
      show(t('nameBox.refused', { text: text.trim() }));
      return;
    }
    // An edit under way belongs to the cell it was made in, so it is written before the
    // cursor leaves it rather than thrown away.
    commitOpenEdit();
    select(range.start, range);
  };

  return { jumpToAddress };
}

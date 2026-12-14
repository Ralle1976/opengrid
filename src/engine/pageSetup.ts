import type { CellBounds, PageSetup, SheetMeta } from '../types/grid';
import { DEFAULT_COL_WIDTH, HEADER_HEIGHT, ROW_HEADER_WIDTH, ROW_HEIGHT } from './gridDefaults';
import { MAX_COLUMNS, MAX_ROWS } from './limits';

/**
 * The page a sheet is printed on: its paper, its margins, the scale it is fitted with
 * and the cells that go to the paper. The browser's print engine lays the pages out;
 * the grid only says what it should know through the `@page` rule and the print area.
 */

/** The widest margin the dialog offers, in millimetres. A4 has 210mm, so half of it is plenty. */
export const MAX_MARGIN_MM = 50;
export const MIN_SCALE = 10;
export const MAX_SCALE = 400;

/** The two papers the dialog offers, in millimetres, standing upright. */
export const PAPER_SIZES: Record<PageSetup['size'], { width: number; height: number }> = {
  a4: { width: 210, height: 297 },
  letter: { width: 215.9, height: 279.4 },
};

/** What a sheet prints with before the user sets anything: the ledger wants the wide side. */
export const DEFAULT_PAGE_SETUP: PageSetup = {
  orientation: 'landscape',
  size: 'a4',
  top: 12,
  bottom: 12,
  left: 10,
  right: 10,
};

/** The margins the dialog offers by their names, in millimetres. */
export const MARGIN_PRESETS = {
  normal: { top: 12, bottom: 12, left: 10, right: 10 },
  wide: { top: 25, bottom: 25, left: 25, right: 25 },
  narrow: { top: 6, bottom: 6, left: 6, right: 6 },
} as const;

export type MarginPreset = keyof typeof MARGIN_PRESETS | 'custom';

/** The preset the margins match, or `custom` when they match none. */
export function marginPresetOf(margins: Pick<PageSetup, 'top' | 'bottom' | 'left' | 'right'>): MarginPreset {
  for (const [name, preset] of Object.entries(MARGIN_PRESETS) as Array<[keyof typeof MARGIN_PRESETS, typeof MARGIN_PRESETS.normal]>) {
    if (
      preset.top === margins.top &&
      preset.bottom === margins.bottom &&
      preset.left === margins.left &&
      preset.right === margins.right
    ) {
      return name;
    }
  }
  return 'custom';
}

/** A CSS pixel is 1/96 inch; a millimetre is 96/25.4 of one. */
const PX_PER_MM = 96 / 25.4;

const margin = (value: number): number =>
  Number.isFinite(value) ? Math.min(MAX_MARGIN_MM, Math.max(0, Math.round(value))) : 0;

/** Cuts a page setup to what a sheet can print: its paper, its margins, its scale and its cells. */
export function sanitizePageSetup(
  setup: PageSetup | undefined,
  sheet: { rows: number; cols: number }
): PageSetup | undefined {
  if (!setup) return undefined;
  const clean: PageSetup = {
    orientation: setup.orientation === 'portrait' ? 'portrait' : 'landscape',
    size: setup.size === 'letter' ? 'letter' : 'a4',
    top: margin(setup.top),
    bottom: margin(setup.bottom),
    left: margin(setup.left),
    right: margin(setup.right),
  };
  if (setup.area) {
    const area = {
      minRow: clampIndex(setup.area.minRow, 0, sheet.rows - 1),
      maxRow: clampIndex(setup.area.maxRow, 0, sheet.rows - 1),
      minCol: clampIndex(setup.area.minCol, 0, sheet.cols - 1),
      maxCol: clampIndex(setup.area.maxCol, 0, sheet.cols - 1),
    };
    clean.area = {
      minRow: Math.min(area.minRow, area.maxRow),
      maxRow: Math.max(area.minRow, area.maxRow),
      minCol: Math.min(area.minCol, area.maxCol),
      maxCol: Math.max(area.minCol, area.maxCol),
    };
  }
  if (setup.fit === 'width' || setup.fit === 'page') {
    // Fitting wins over a scale; a file that carries both keeps the fitting.
    clean.fit = setup.fit;
  } else if (Number.isFinite(setup.scale)) {
    clean.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(setup.scale as number)));
  }
  return clean;
}

function clampIndex(value: number, low: number, high: number): number {
  if (!Number.isFinite(value)) return low;
  return Math.min(high, Math.max(low, Math.round(value)));
}

/** The paper as it lies: a landscape page is the upright paper turned. */
export function paperSizeMm(setup: PageSetup): { width: number; height: number } {
  const upright = PAPER_SIZES[setup.size];
  return setup.orientation === 'landscape'
    ? { width: upright.height, height: upright.width }
    : { width: upright.width, height: upright.height };
}

/** The cells the paper shows: the set area, or the whole sheet. */
export function printedArea(setup: PageSetup | undefined, sheet: SheetMeta): CellBounds {
  return (
    setup?.area ?? {
      minRow: 0,
      maxRow: Math.min(sheet.rows, MAX_ROWS) - 1,
      minCol: 0,
      maxCol: Math.min(sheet.cols, MAX_COLUMNS) - 1,
    }
  );
}

/**
 * The size of the sheet on the paper, in percent. A custom scale is taken as it was
 * set; fitting to the width or to a whole page is measured from the columns and rows
 * of the printed area, and stops where the dialog's slider stops.
 */
export function printScalePercent(setup: PageSetup | undefined, sheet: SheetMeta): number {
  if (!setup) return 100;
  if (!setup.fit) return Math.min(MAX_SCALE, Math.max(MIN_SCALE, setup.scale ?? 100));
  const area = printedArea(setup, sheet);
  const paper = paperSizeMm(setup);
  const contentWidth = Math.max(1, (paper.width - setup.left - setup.right) * PX_PER_MM);
  const contentHeight = Math.max(1, (paper.height - setup.top - setup.bottom) * PX_PER_MM);

  let tableWidth = ROW_HEADER_WIDTH;
  for (let col = area.minCol; col <= area.maxCol; col++) {
    tableWidth += sheet.colWidths[col] ?? DEFAULT_COL_WIDTH;
  }
  const widthFit = contentWidth / tableWidth;
  let scale = widthFit;
  if (setup.fit === 'page') {
    let tableHeight = HEADER_HEIGHT;
    for (let row = area.minRow; row <= area.maxRow; row++) {
      tableHeight += sheet.rowHeights?.[row] ?? ROW_HEIGHT;
    }
    scale = Math.min(widthFit, contentHeight / tableHeight);
  }
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(scale * 100)));
}

/**
 * The rule the printed page follows. It stands apart from the stylesheet because the
 * page depends on the sheet: its paper, its margins, its scale and the cells its area
 * keeps. The zoom scales the table itself, so the browser's page still breaks where the
 * paper ends.
 */
export function pageSetupCss(setup: PageSetup | undefined, sheet: SheetMeta | undefined): string {
  const effective = setup ?? DEFAULT_PAGE_SETUP;
  const paper = paperSizeMm(effective);
  const zoom = sheet ? printScalePercent(setup, sheet) / 100 : 1;
  const rules = [
    `@page { size: ${round(paper.width)}mm ${round(paper.height)}mm; margin: ${effective.top}mm ${effective.right}mm ${effective.bottom}mm ${effective.left}mm; }`,
  ];
  // A hundred percent is what the table already is; a rule for it would only be noise.
  if (Math.abs(zoom - 1) > 0.001) rules.push(`.og-grid-table { zoom: ${round(zoom * 1000) / 1000}; }`);
  return `@media print {\n  ${rules.join('\n  ')}\n}`;
}

const round = (value: number): number => Math.round(value * 10) / 10;


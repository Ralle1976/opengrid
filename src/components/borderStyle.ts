import { styleKey } from '../engine/address';
import type { CellStyle } from '../types/grid';

/**
 * The edges a cell draws: a drawn edge shows once, so where the neighbour above or
 * left draws its bottom or right edge, this cell keeps its top or left quiet and the
 * two share one line.
 */
export function collapsedBorderStyle(
  styles: Record<string, CellStyle>,
  row: number,
  col: number
): Record<string, string | undefined> {
  const borders = styles[styleKey(row, col)]?.borders;
  if (!borders) return {};
  const above = row > 0 ? styles[styleKey(row - 1, col)]?.borders : undefined;
  const leftCell = col > 0 ? styles[styleKey(row, col - 1)]?.borders : undefined;
  const edge = (color?: string) => (color ? `1px solid #${color}` : undefined);
  return {
    borderTop: above?.bottom ? undefined : edge(borders.top),
    borderLeft: leftCell?.right ? undefined : edge(borders.left),
    borderRight: edge(borders.right),
    borderBottom: edge(borders.bottom),
  };
}

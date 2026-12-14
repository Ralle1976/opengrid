/**
 * Reads the parts of a SheetJS cell style the grid understands. The community build parses a
 * foreign file's fill into the style's top level (`patternType` plus `fgColor`), and drops font
 * and alignment information, so the fill colour is the one colour an imported workbook carries.
 */
export function fillColorFromXlsxStyle(style: unknown): string | undefined {
  if (!style || typeof style !== 'object') return undefined;
  const s = style as { patternType?: unknown; fgColor?: { rgb?: unknown } };
  if (s.patternType !== 'solid') return undefined;
  const rgb = s.fgColor?.rgb;
  if (typeof rgb !== 'string') return undefined;
  // A writer stores the alpha in front of the rgb; the grid keeps the 6-digit rgb only.
  const m = rgb.match(/^(?:[0-9a-f]{2})?([0-9a-f]{6})$/i);
  return m ? m[1].toUpperCase() : undefined;
}

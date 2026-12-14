import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HEADER_HEIGHT, ROW_HEADER_WIDTH, ROW_HEIGHT } from './gridDefaults';

// Vitest hands a CSS import back empty, so the stylesheet is read from disk instead.
// The grid's rules live in grid.css and the parts it imports, so the whole family is read.
const gridCss = ['grid.css', 'grid.heads.css', 'grid.cells.css', 'grid.overlays.css']
  .map((name) => readFileSync(resolve(process.cwd(), 'src/styles', name), 'utf8'))
  .join('\n');

/**
 * A frozen band is placed from the constants in gridDefaults.ts, while the browser lays the
 * rows out from the custom properties in the grid's styles. If the two drift apart the band
 * pins the wrong row and the sheet scrolls underneath it, which no unit test of either side
 * would catch.
 */
function declaredPx(token: string): number {
  const match = gridCss.match(new RegExp(`${token}:\\s*(\\d+(?:\\.\\d+)?)px`));
  if (!match) throw new Error(`the grid styles do not declare ${token} in px`);
  return Number(match[1]);
}

describe('grid geometry stays in step between TypeScript and CSS', () => {
  it('declares a row height that matches the constant', () => {
    expect(declaredPx('--og-row-height')).toBe(ROW_HEIGHT);
  });

  it('declares a header height that matches the constant', () => {
    expect(declaredPx('--og-header-height')).toBe(HEADER_HEIGHT);
  });

  it('declares a row-header width that matches the constant', () => {
    expect(declaredPx('--og-row-header-width')).toBe(ROW_HEADER_WIDTH);
  });

  it('sizes the cells, headers and gutter from those properties, not from literals', () => {
    // Outside the block that defines them, the geometry may only appear as a property, so a
    // literal left behind in a rule is exactly the drift this test exists for.
    const outsideRoot = gridCss.replace(/:root\s*\{[^}]*\}/, '');
    const literals = outsideRoot.match(/(?:26|46)px/g) ?? [];
    expect(literals).toEqual([]);
  });
});

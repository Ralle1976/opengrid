import type { CellBorders, CellStyle } from '../../types/grid';

/**
 * How a cell style looks in the parts of an .xlsx: a font, a fill, a border, an alignment
 * and a number format. The parts are written apart from one another, so a style that only
 * asks for a colour leaves the font as it is.
 */

/** The font the sheet's cells wear by default; a new font follows it in size and name. */
export interface FontBase {
  size: string;
  name: string;
}

/** The colour a style names, when it names one at all. */
export function hexColor(rgb: string | undefined): string | undefined {
  if (!rgb) return undefined;
  const m = rgb.replace('#', '').match(/^[0-9a-fA-F]{6}$/);
  return m ? m[0].toUpperCase() : undefined;
}

/** The OOXML colours carry the alpha in front; the grid keeps six hex digits. */
export function argb(rgb: string): string {
  return `FF${rgb.replace('#', '').toUpperCase()}`;
}

/** Whether a style shows anything at all; a style without any of it needs no entry. */
export function showsSomething(style: CellStyle): boolean {
  if (style.bold || style.italic || style.underline || style.strike) return true;
  if (style.fontColor || style.fillColor || style.wrap || style.valign) return true;
  if (style.numFmt && style.numFmt !== 'general') return true;
  if (style.formatCode && style.formatCode !== 'General') return true;
  if (style.locked === false) return true;
  return Boolean(style.borders && Object.values(style.borders).some(Boolean));
}

/** The text a style is recognised by; two styles with the same text are the same style. */
export function signatureOf(style: CellStyle): string {
  const borders = style.borders ?? {};
  const align = style.align && style.align !== 'auto' ? style.align : '';
  return [
    style.bold ? 'b' : '',
    style.italic ? 'i' : '',
    style.underline ? 'u' : '',
    style.strike ? 's' : '',
    style.valign ?? '',
    style.locked === false ? 'open' : '',
    hexColor(style.fontColor) ?? '',
    hexColor(style.fillColor) ?? '',
    align,
    style.wrap ? 'w' : '',
    style.numFmt ?? '',
    style.formatCode ?? '',
    style.decimals ?? '',
    style.currencyCode ?? '',
    borders.top ?? '',
    borders.right ?? '',
    borders.bottom ?? '',
    borders.left ?? '',
  ].join('|');
}

/** Whether the style changes the font at all; a style that does not keeps the sheet's font. */
export function changesFont(style: CellStyle): boolean {
  return Boolean(style.bold || style.italic || style.underline || style.strike || hexColor(style.fontColor));
}

export function fontXml(style: CellStyle, base: FontBase): string {
  // The order the schema asks for: the weight, the slant and the lines, then the size, the colour and the name.
  const parts = [
    style.bold ? '<b/>' : '',
    style.italic ? '<i/>' : '',
    style.strike ? '<strike/>' : '',
    style.underline ? '<u/>' : '',
    `<sz val="${base.size}"/>`,
  ];
  const color = hexColor(style.fontColor);
  parts.push(color ? `<color rgb="${argb(color)}"/>` : '<color theme="1"/>');
  parts.push(`<name val="${base.name}"/><family val="2"/>`);
  return `<font>${parts.join('')}</font>`;
}

export function fillXml(color: string): string {
  return `<fill><patternFill patternType="solid"><fgColor rgb="${argb(color)}"/><bgColor indexed="64"/></patternFill></fill>`;
}

export function borderXml(borders: CellBorders): string {
  const edge = (name: 'left' | 'right' | 'top' | 'bottom', color: string | undefined) => {
    const rgb = hexColor(color);
    return rgb ? `<${name} style="thin"><color rgb="${argb(rgb)}"/></${name}>` : `<${name}/>`;
  };
  return (
    `<border>${edge('left', borders.left)}${edge('right', borders.right)}` +
    `${edge('top', borders.top)}${edge('bottom', borders.bottom)}<diagonal/></border>`
  );
}

export function alignmentXml(style: CellStyle): string | null {
  const horizontal =
    style.align === 'left' || style.align === 'center' || style.align === 'right'
      ? style.align
      : undefined;
  // The file spells the middle of the cell the way a page does; the grid the way a table does.
  const vertical =
    style.valign === 'middle'
      ? 'center'
      : style.valign === 'top' || style.valign === 'bottom'
        ? style.valign
        : undefined;
  if (!horizontal && !style.wrap && !vertical) return null;
  const attrs = `${horizontal ? ` horizontal="${horizontal}"` : ''}${vertical ? ` vertical="${vertical}"` : ''}${
    style.wrap ? ' wrapText="1"' : ''
  }`;
  return `<alignment${attrs}/>`;
}

/** The lock of one cell; a locked cell is what the file holds anyway, so only the open one is written. */
export function protectionXml(style: CellStyle): string | null {
  return style.locked === false ? '<protection locked="0"/>' : null;
}

/** The characters a format code may not carry into the file as they are. */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

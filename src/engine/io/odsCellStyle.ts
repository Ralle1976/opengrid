// The looks of the cells in an .ods. The library writes the values and leaves the looks
// to this part: every distinct look becomes one style of the automatic styles, and the
// cells name it. A look without a counterpart in the file is left out, never guessed.

import type { CellStyle, HorizontalAlign, NumberFormat } from '../../types/grid';
import type { CurrencySpec } from '../currency';
import { CURRENCY_CODES, isCurrencyCode } from '../currency';

/** The data style each number format wears; a format without one is no format. */
const DATA_STYLE_BY_FMT: Record<Exclude<NumberFormat, 'general'>, string> = {
  currency: 'N_og_curr',
  percent: 'N_og_pct',
  number: 'N_og_num',
  date: 'N_og_date',
  datetime: 'N_og_datetime',
  time: 'N_og_time',
  scientific: 'N_og_sci',
  accounting: 'N_og_acct',
};

function alignToFoTextAlign(align: HorizontalAlign | undefined): string | undefined {
  if (align === 'left') return 'start';
  if (align === 'center') return 'center';
  if (align === 'right') return 'end';
  return undefined;
}

/** The colour with its leading '#', the way an ODF attribute spells it. */
const hexColor = (rgb: string | undefined): string | undefined =>
  /^[0-9A-Fa-f]{6}$/.test(rgb ?? '') ? `#${(rgb as string).toUpperCase()}` : undefined;

/**
 * The name of the file's style that shows a cell's look. The styles it needs go into the
 * list of automatic styles, where a data style of a foreign currency is added on the way.
 */
export function createOdsCellStyler(autoStyles: string[], currency: CurrencySpec) {
  // Every code of its own wears a data style of its own: a data style can name one money only.
  const currencyStyleNames = new Map<string, string>();
  const currencyDataStyleName = (code: string | undefined): string => {
    // A cell without a code, or with the language's own, keeps the style the file starts with.
    const key = code && isCurrencyCode(code) ? code.toUpperCase() : '';
    if (key === '' || key === currency.code) return 'N_og_curr';
    const existing = currencyStyleNames.get(key);
    if (existing) return existing;
    const name = `N_og_curr_${key}`;
    // A code the catalog does not know travels as its code, the way a stranger's money must.
    const symbol = CURRENCY_CODES[key]?.symbol ?? key;
    autoStyles.push(
      `<number:currency-style style:name="${name}"><number:currency-symbol>${symbol}</number:currency-symbol><number:number number:decimal-places="2" number:min-integer-digits="1" number:grouping="true"/></number:currency-style>`
    );
    currencyStyleNames.set(key, name);
    return name;
  };

  const styleNames = new Map<string, string>();
  return (st: CellStyle): string | undefined => {
    const fmt =
      st.numFmt &&
      st.numFmt !== 'general' &&
      Object.prototype.hasOwnProperty.call(DATA_STYLE_BY_FMT, st.numFmt)
        ? st.numFmt
        : undefined;
    const bold = Boolean(st.bold);
    const italic = Boolean(st.italic);
    const align = alignToFoTextAlign(st.align);
    const fontColor = hexColor(st.fontColor);
    const fillColor = hexColor(st.fillColor);
    const wrap = Boolean(st.wrap);
    const bTop = hexColor(st.borders?.top);
    const bRight = hexColor(st.borders?.right);
    const bBottom = hexColor(st.borders?.bottom);
    const bLeft = hexColor(st.borders?.left);
    const lines = `${st.underline ? 'u' : ''}${st.strike ? 's' : ''}`;
    const valign =
      st.valign === 'top' || st.valign === 'middle' || st.valign === 'bottom'
        ? st.valign
        : undefined;
    // A cell is locked unless its look opens it, so only the open cell needs the file to say so.
    const open = st.locked === false;
    if (
      !fmt &&
      !bold &&
      !italic &&
      !align &&
      !fontColor &&
      !fillColor &&
      !wrap &&
      !bTop &&
      !bRight &&
      !bBottom &&
      !bLeft &&
      !lines &&
      !valign &&
      !open
    ) {
      return undefined;
    }

    const decimalsTag = fmt === 'number' && st.decimals === 0 ? '0' : '';
    const sig = [
      fmt ?? '', decimalsTag, st.currencyCode ?? '', bold ? 'b' : '', italic ? 'i' : '', align ?? '',
      fontColor ?? '', fillColor ?? '', wrap ? 'w' : '', bTop ?? '', bRight ?? '', bBottom ?? '',
      bLeft ?? '', lines, valign ?? '', open ? 'o' : '',
    ].join('|');
    const existing = styleNames.get(sig);
    if (existing) return existing;

    const styleName = `ce_og_${styleNames.size + 1}`;
    styleNames.set(sig, styleName);
    // The money of a currency cell follows its code; the other formats keep their one style.
    const dataAttr = fmt
      ? ` style:data-style-name="${
          fmt === 'currency'
            ? currencyDataStyleName(st.currencyCode)
            : fmt === 'number' && st.decimals === 0
              ? 'N_og_num_0'
              : DATA_STYLE_BY_FMT[fmt]
        }"`
      : '';
    // The schema order for a table-cell style is cell properties, then paragraph, then text.
    // hexColor hands the colour over with its leading '#', so the attribute needs no second one.
    const borderEdge = (name: string, rgb: string | undefined): string =>
      rgb ? ` fo:border-${name}="0.75pt solid ${rgb}"` : '';
    const cellProps =
      fillColor || bTop || bRight || bBottom || bLeft || open
        ? `<style:table-cell-properties${fillColor ? ` fo:background-color="${fillColor}"` : ''}${borderEdge('top', bTop)}${borderEdge('right', bRight)}${borderEdge('bottom', bBottom)}${borderEdge('left', bLeft)}${
            open ? ' style:cell-protect="none"' : ''
          }/>`
        : '';
    const textPropsParts: string[] = [];
    if (bold) textPropsParts.push(' fo:font-weight="bold"');
    if (italic) textPropsParts.push(' fo:font-style="italic"');
    if (fontColor) textPropsParts.push(` fo:color="${fontColor}"`);
    if (wrap) textPropsParts.push(' fo:wrap-option="wrap"');
    if (st.underline) textPropsParts.push(' style:text-underline-style="solid"');
    if (st.strike) textPropsParts.push(' style:text-line-through-style="solid"');
    const textProps =
      textPropsParts.length > 0 ? `<style:text-properties${textPropsParts.join('')}/>` : '';
    const paraProps =
      align || valign
        ? `<style:paragraph-properties${align ? ` fo:text-align="${align}"` : ''}${
            valign ? ` style:vertical-align="${valign}"` : ''
          }/>`
        : '';
    autoStyles.push(
      `<style:style style:name="${styleName}" style:family="table-cell" style:parent-style-name="Default"${dataAttr}>${cellProps}${paraProps}${textProps}</style:style>`
    );
    return styleName;
  };
}

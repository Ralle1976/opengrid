import * as XLSX from 'xlsx';
import type { CellStyle, HorizontalAlign, NumberFormat } from '../../types/grid';
import { styleKey } from '../address';
import { CURRENCY_BY_LOCALE, CURRENCY_CODES, isCurrencyCode } from '../currency';
import { serialToIsoDate, serialToIsoDateTime, serialToIsoTime } from '../dateFormat';
import type { WorkbookEngine } from '../workbookEngine';
import { getXmlAttr } from './xml';

function alignToFoTextAlign(align: HorizontalAlign | undefined): string | undefined {
  if (align === 'left') return 'start';
  if (align === 'center') return 'center';
  if (align === 'right') return 'end';
  return undefined;
}

/** The data style each number format wears; a format without one is no format. */
const DATA_STYLE_BY_FMT: Record<Exclude<NumberFormat, 'general'>, string> = {
  currency: 'N_og_curr',
  percent: 'N_og_pct',
  number: 'N_og_num',
  date: 'N_og_date',
  datetime: 'N_og_datetime',
  time: 'N_og_time',
};

export function injectOdsStylesAndColWidths(
  odsBytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  try {
    const cfb = XLSX.CFB.read(odsBytes, { type: 'array' });
    const entry = XLSX.CFB.find(cfb, 'content.xml');
    if (!entry?.content) return odsBytes;

    let xml = new TextDecoder().decode(
      entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content)
    );
    // The styles below go into that block; naming one without defining it makes the file unreadable.
    if (!xml.includes('</office:automatic-styles>')) return odsBytes;

    const sheetsMeta = engine.getSheets();
    // The currency follows the language of the interface, so a German sheet is written in euros.
    const currency = CURRENCY_BY_LOCALE[engine.getLocale()];
    const autoStyles: string[] = [
      `<number:currency-style style:name="N_og_curr"><number:currency-symbol>${currency.symbol}</number:currency-symbol><number:number number:decimal-places="2" number:min-integer-digits="1" number:grouping="true"/></number:currency-style>`,
      '<number:percentage-style style:name="N_og_pct"><number:number number:decimal-places="1" number:min-integer-digits="1"/><number:text>%</number:text></number:percentage-style>',
      '<number:number-style style:name="N_og_num"><number:number number:decimal-places="2" number:min-integer-digits="1" number:grouping="true"/></number:number-style>',
      '<number:number-style style:name="N_og_num_0"><number:number number:decimal-places="0" number:min-integer-digits="1" number:grouping="true"/></number:number-style>',
      '<number:date-style style:name="N_og_date"><number:year number:style="long"/><number:text>-</number:text><number:month number:style="long"/><number:text>-</number:text><number:day number:style="long"/></number:date-style>',
      '<number:date-style style:name="N_og_datetime"><number:year number:style="long"/><number:text>-</number:text><number:month number:style="long"/><number:text>-</number:text><number:day number:style="long"/><number:text> </number:text><number:hours number:style="long"/><number:text>:</number:text><number:minutes number:style="long"/></number:date-style>',
      '<number:time-style style:name="N_og_time"><number:hours number:style="long"/><number:text>:</number:text><number:minutes number:style="long"/></number:time-style>',
    ];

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

    const cellStyleNames = new Map<string, string>();
    const hexColor = (rgb: string | undefined): string | undefined =>
      /^[0-9A-Fa-f]{6}$/.test(rgb ?? '') ? `#${(rgb as string).toUpperCase()}` : undefined;
    const getOrCreateCellStyleName = (st: CellStyle): string | undefined => {
      const fmt = st.numFmt && st.numFmt !== 'general' ? st.numFmt : undefined;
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
      if (!fmt && !bold && !italic && !align && !fontColor && !fillColor && !wrap && !bTop && !bRight && !bBottom && !bLeft) return undefined;

      const decimalsTag = fmt === 'number' && st.decimals === 0 ? '0' : '';
      const sig = `${fmt ?? ''}|${decimalsTag}|${st.currencyCode ?? ''}|${bold ? 'b' : ''}|${italic ? 'i' : ''}|${align ?? ''}|${fontColor ?? ''}|${fillColor ?? ''}|${wrap ? 'w' : ''}|${bTop ?? ''}|${bRight ?? ''}|${bBottom ?? ''}|${bLeft ?? ''}`;
      const existing = cellStyleNames.get(sig);
      if (existing) return existing;

      const styleName = `ce_og_${cellStyleNames.size + 1}`;
      cellStyleNames.set(sig, styleName);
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
        (fillColor || bTop || bRight || bBottom || bLeft)
          ? `<style:table-cell-properties${fillColor ? ` fo:background-color="${fillColor}"` : ''}${borderEdge('top', bTop)}${borderEdge('right', bRight)}${borderEdge('bottom', bBottom)}${borderEdge('left', bLeft)}/>`
          : '';
      const textPropsParts: string[] = [];
      if (bold) textPropsParts.push(' fo:font-weight="bold"');
      if (italic) textPropsParts.push(' fo:font-style="italic"');
      if (fontColor) textPropsParts.push(` fo:color="${fontColor}"`);
      if (wrap) textPropsParts.push(' fo:wrap-option="wrap"');
      const textProps =
        textPropsParts.length > 0 ? `<style:text-properties${textPropsParts.join('')}/>` : '';
      const paraProps = align
        ? `<style:paragraph-properties fo:text-align="${align}"/>`
        : '';
      autoStyles.push(
        `<style:style style:name="${styleName}" style:family="table-cell" style:parent-style-name="Default"${dataAttr}>${cellProps}${paraProps}${textProps}</style:style>`
      );
      return styleName;
    };

    let sheetIdx = 0;
    xml = xml.replace(/<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/g, (full, tAttrs, tBody) => {
      const meta = sheetsMeta[sheetIdx++];
      if (!meta) return full;

      let colDecls = '';
      if (Object.keys(meta.colWidths).length > 0) {
        const maxCol = Math.max(...Object.keys(meta.colWidths).map(Number));
        for (let c = 0; c <= maxCol; c++) {
          const px = meta.colWidths[c];
          if (px) {
            const colStyleName = `co_og_${sheetIdx}_${c}`;
            const pt = (px * 0.75).toFixed(2);
            autoStyles.push(
              `<style:style style:name="${colStyleName}" style:family="table-column"><style:table-column-properties style:column-width="${pt}pt"/></style:style>`
            );
            colDecls += `<table:table-column table:style-name="${colStyleName}"/>`;
          } else {
            colDecls += '<table:table-column/>';
          }
        }
      }

      // Cells a style covers but the value writer left out: an empty cell carries no element,
      // so the look would fall off the file. Repeated placeholders hold the column positions.
      const styledTrailingCells = (r: number, from: number): string => {
        const columns = Object.keys(meta.styles)
          .map((key) => key.split(':'))
          .filter(([kr]) => Number(kr) === r)
          .map(([, kc]) => Number(kc))
          .filter((c) => c >= from)
          .sort((a, b) => a - b);
        let out = '';
        let at = from;
        for (const c of columns) {
          const st = meta.styles[styleKey(r, c)];
          const styleName = st ? getOrCreateCellStyleName(st) : undefined;
          if (!styleName) continue;
          if (c > at) out += `<table:table-cell table:number-columns-repeated="${c - at}"/>`;
          out += `<table:table-cell table:style-name="${styleName}"/>`;
          at = c + 1;
        }
        return out;
      };

      let rowIdx = 0;
      // A row the user made taller names a style of its own; the height travels in points.
      const rowAttrs = (attrs: string, r: number): string => {
        const px = meta.rowHeights?.[r];
        if (px === undefined) return attrs;
        const rowStyleName = `ro_og_${sheetIdx}_${r}`;
        const pt = (px * 0.75).toFixed(2);
        autoStyles.push(
          `<style:style style:name="${rowStyleName}" style:family="table-row"><style:table-row-properties style:row-height="${pt}pt" style:use-optimal-row-height="false"/></style:style>`
        );
        return `${attrs.replace(/\s*table:style-name="[^"]*"/g, '')} table:style-name="${rowStyleName}"`;
      };
      const styledBody = tBody.replace(
        /<table:table-row\b([^>]*)>([\s\S]*?)<\/table:table-row>/g,
        (_rowFull: string, rAttrs: string, rBody: string) => {
          const repeats = Math.max(1, Number(getXmlAttr(rAttrs, 'table:number-rows-repeated') ?? '1') || 1);
          const r = rowIdx;
          rowIdx += repeats;
          let colIdx = 0;
          const styledRowBody = rBody.replace(
            /<table:table-cell\b([^>]*?)(\/?>)/g,
            (cellOpen: string, cAttrs: string, close: string) => {
              // A gap in the row travels as one repeated cell; the styles live at the real column.
              const repeat = Number(getXmlAttr(cAttrs, 'table:number-columns-repeated') ?? '1') || 1;
              const c = colIdx;
              colIdx += repeat;
              const st = meta.styles[styleKey(r, c)];
              if (!st) return cellOpen;
              const styleName = getOrCreateCellStyleName(st);
              if (!styleName) return cellOpen;

              let nextAttrs = cAttrs.replace(/\s*table:style-name="[^"]*"/g, '');
              nextAttrs += ` table:style-name="${styleName}"`;
              if (st.numFmt === 'currency' && nextAttrs.includes('office:value-type="float"')) {
                // The cell names its money; a style without a code keeps the language's own.
                const code =
                  st.currencyCode && isCurrencyCode(st.currencyCode) ? st.currencyCode : currency.code;
                nextAttrs = nextAttrs.replace(
                  'office:value-type="float"',
                  `office:value-type="currency" office:currency="${code}"`
                );
              } else if (st.numFmt === 'percent' && nextAttrs.includes('office:value-type="float"')) {
                nextAttrs = nextAttrs.replace('office:value-type="float"', 'office:value-type="percentage"');
              } else if (st.numFmt === 'time' && nextAttrs.includes('office:value-type="float"')) {
                // A time of the day travels as a time, so the file shows a clock and not a number.
                const serial = Number(getXmlAttr(cAttrs, 'office:value'));
                if (Number.isFinite(serial)) {
                  nextAttrs = nextAttrs
                    .replace(/\s*office:value="[^"]*"/g, '')
                    .replace(
                      'office:value-type="float"',
                      `office:value-type="time" office:time-value="${serialToIsoTime(serial)}"`
                    );
                }
              } else if (
                (st.numFmt === 'date' || st.numFmt === 'datetime') &&
                nextAttrs.includes('office:value-type="float"')
              ) {
                // A date travels as a date, so the file shows a day and not a number.
                const serial = Number(getXmlAttr(cAttrs, 'office:value'));
                if (Number.isFinite(serial)) {
                  const day = st.numFmt === 'date' ? serialToIsoDate(serial) : serialToIsoDateTime(serial);
                  nextAttrs = nextAttrs
                    .replace(/\s*office:value="[^"]*"/g, '')
                    .replace(
                      'office:value-type="float"',
                      `office:value-type="date" office:date-value="${day}"`
                    );
                }
              }
              return `<table:table-cell${nextAttrs}${close}`;
            }
          );
          // A run of equal rows travels as one repeated element; a height falls on one row of
          // the run, so the element is split into the rows before it, that row, and the rest.
          const segments: Array<{ count: number; row?: number }> = [];
          let at = r;
          for (const wanted of Object.keys(meta.rowHeights ?? {}).map(Number).sort((a, b) => a - b)) {
            if (wanted < r || wanted >= r + repeats) continue;
            if (wanted > at) segments.push({ count: wanted - at });
            segments.push({ count: 1, row: wanted });
            at = wanted + 1;
          }
          if (r + repeats > at) segments.push({ count: r + repeats - at });

          return segments
            .map((segment, index) => {
              let attrs = index === 0 ? rAttrs : '';
              if (segment.row !== undefined) attrs = rowAttrs(attrs, segment.row);
              const repeated =
                segment.count > 1 ? ` table:number-rows-repeated="${segment.count}"` : '';
              const content = index === 0 ? `${styledRowBody}${styledTrailingCells(r, colIdx)}` : '';
              return `<table:table-row${attrs}${repeated}>${content}</table:table-row>`;
            })
            .join('');
        }
      );

      // Styles and heights below the file's last row: their rows do not exist yet, so they
      // travel as new ones. A row that only carries a height has no cell to write.
      const lateRows = new Map<number, string>();
      for (const key of Object.keys(meta.styles)) {
        const r = Number(key.split(':')[0]);
        if (!Number.isInteger(r) || r < rowIdx) continue;
        const cells = styledTrailingCells(r, 0);
        if (cells.length > 0) lateRows.set(r, cells);
      }
      for (const r of Object.keys(meta.rowHeights ?? {}).map(Number)) {
        if (!Number.isInteger(r) || r < rowIdx || lateRows.has(r)) continue;
        lateRows.set(r, '');
      }
      const missingRows = [...lateRows.keys()]
        .sort((a, b) => a - b)
        .reduce((out, r, index, all) => {
          // The rows between the last written one and this one are plain, and a run of them
          // travels as one repeated element.
          const previous = index === 0 ? rowIdx : all[index - 1] + 1;
          const gap = r - previous;
          const filler = gap > 0 ? `<table:table-row table:number-rows-repeated="${gap}"/>` : '';
          const styleName = meta.rowHeights?.[r] !== undefined ? rowAttrs('', r) : '';
          return `${out}${filler}<table:table-row${styleName}>${lateRows.get(r)}</table:table-row>`;
        }, '');
      return `<table:table${tAttrs}>${colDecls}${styledBody}${missingRows}</table:table>`;
    });

    xml = xml.replace('</office:automatic-styles>', `${autoStyles.join('')}</office:automatic-styles>`);
    const encoded = new TextEncoder().encode(xml);
    entry.content = encoded;
    entry.size = encoded.length;
    const written = XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip' });
    return new Uint8Array(written);
  } catch {
    return odsBytes;
  }
}

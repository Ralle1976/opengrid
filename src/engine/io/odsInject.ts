import * as XLSX from 'xlsx';
import { styleKey } from '../address';
import { CURRENCY_BY_LOCALE, isCurrencyCode } from '../currency';
import { serialToIsoDate, serialToIsoDateTime, serialToIsoTime } from '../dateFormat';
import type { WorkbookEngine } from '../workbookEngine';
import { createOdsCellStyler } from './odsCellStyle';
import { ODS_ROW, ODS_TABLE } from './odsContent';
import { getXmlAttr } from './xml';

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
      // A scientific number is a style of its own kind in ODF; a plain number style cannot carry an exponent.
      '<number:scientific-number-style style:name="N_og_sci"><number:scientific-number number:decimal-places="2" number:min-integer-digits="1" number:min-exponent-digits="2"/></number:scientific-number-style>',
    ];
    // The ledger format lines its column up with a blank the width of a bracket and puts a
    // negative sum in brackets; SheetJS only parses a single value()>=0 map cleanly without errors.
    const LEDGER_DIGITS = '<number:number number:decimal-places="2" number:min-integer-digits="1" number:grouping="true"/>';
    autoStyles.push(
      `<number:number-style style:name="N_og_acctP0" style:volatile="true"><number:text>_(* </number:text>${LEDGER_DIGITS}<number:text>_)</number:text></number:number-style>`,
      `<number:number-style style:name="N_og_acct"><number:text>_(* \\(</number:text>${LEDGER_DIGITS}<number:text>\\)</number:text>` +
        '<style:map style:condition="value()&gt;=0" style:apply-style-name="N_og_acctP0"/></number:number-style>'
    );

    const cellStyleName = createOdsCellStyler(autoStyles, currency);
    if (sheetsMeta.some((sheet) => sheet.hidden)) {
      autoStyles.push(
        '<style:style style:name="ta_og_hidden" style:family="table" style:master-page-name="mp1"><style:table-properties table:display="false" style:writing-mode="lr-tb"/></style:style>'
      );
    }

    let sheetIdx = 0;
    xml = xml.replace(ODS_TABLE, (full, tAttrs, tBody?: string) => {
      const meta = sheetsMeta[sheetIdx++];
      if (!meta) return full;
      tBody ??= '';

      let colDecls = '';
      const validColIndices = Object.keys(meta.colWidths)
        .filter((k) => /^\d+$/.test(k))
        .map(Number)
        .filter((c) => Number.isInteger(c) && c >= 0);
      if (validColIndices.length > 0) {
        const maxCol = Math.max(...validColIndices);
        for (let c = 0; c <= maxCol; c++) {
          const px = meta.colWidths[c];
          if (typeof px === 'number' && Number.isFinite(px) && px > 0) {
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
          const styleName = st ? cellStyleName(st) : undefined;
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
        ODS_ROW,
        (_rowFull: string, rAttrs: string, rBody?: string) => {
          rBody ??= '';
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
              const styleName = cellStyleName(st);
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
      const nextTableAttrs = meta.hidden
        ? tAttrs.includes('table:style-name=')
          ? tAttrs.replace(/table:style-name="[^"]*"/, 'table:style-name="ta_og_hidden"')
          : `${tAttrs} table:style-name="ta_og_hidden"`
        : tAttrs;
      return `<table:table${nextTableAttrs}>${colDecls}${styledBody}${missingRows}</table:table>`;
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

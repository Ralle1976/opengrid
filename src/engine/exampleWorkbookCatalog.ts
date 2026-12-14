// The product catalog workbook of the Examples & Demo Lab.

import type { CellStyle, ParsedSheetData, RawCellValue } from '../types/grid';
import { styleKey } from './address';
import type { FormulaLocale } from './formulaLocale';
import { headerRowStyle } from './exampleWorkbookShared';

export function buildProductCatalog(locale: FormulaLocale): ParsedSheetData[] {
  const de = locale === 'de';
  const sheetName = de ? 'Katalog' : 'Catalog';

  const items: [string, string, string, number, number, number][] = [
    ['SKU-101', de ? 'Ergonomie-Tastatur Pro' : 'Ergonomic Keyboard Pro', 'Hardware', 58, 129, 44],
    ['SKU-102', de ? '4K USB-C Dock' : '4K USB-C Dock', 'Hardware', 92, 189, 28],
    ['SKU-103', de ? 'Enterprise-Lizenz (1J)' : 'Enterprise License (1Y)', 'Software', 45, 290, 999],
    ['SKU-104', de ? 'Studio-Mikrofon X2' : 'Studio Microphone X2', 'Audio', 74, 169, 19],
    ['SKU-105', de ? 'NVMe-SSD 2 TB' : 'NVMe SSD 2 TB', 'Hardware', 88, 159, 63],
    ['SKU-106', de ? 'Team-Add-on (5 Plätze)' : 'Team Add-on (5 Seats)', 'Software', 30, 149, 500],
    ['SKU-107', de ? 'Monitorarm Dual' : 'Dual Monitor Arm', 'Hardware', 41, 99, 37],
    ['SKU-108', de ? 'Noise-Cancelling-Headset' : 'ANC Studio Headset', 'Audio', 82, 199, 22],
  ];

  const rows: RawCellValue[][] = [
    [de ? 'Artikel- & Preiskatalog (XLOOKUP, VLOOKUP, INDEX/MATCH)' : 'Product & Price Catalog (XLOOKUP, VLOOKUP, INDEX/MATCH)', null, null, null, null, null, null],
    [
      'SKU',
      de ? 'Artikel' : 'Product',
      de ? 'Kategorie' : 'Category',
      de ? 'Einkauf' : 'Unit Cost',
      de ? 'Listenpreis' : 'List Price',
      de ? 'Marge %' : 'Margin %',
      de ? 'Bestand' : 'Stock',
    ],
  ];

  items.forEach(([sku, name, cat, cost, price, stock], idx) => {
    const r = idx + 3;
    rows.push([sku, name, cat, cost, price, `=IFERROR((E${r}-D${r})/E${r},0)`, stock]);
  });

  rows.push([null, null, null, null, null, null, null]);
  rows.push([
    de ? 'Schnellsuche (Lookup-Rechner)' : 'Quick Lookup Calculator',
    de ? 'Ergebnis' : 'Result',
    null,
    de ? 'Kategorie-Auswertung' : 'Category Rollup',
    de ? 'Artikelanzahl' : 'Items',
    de ? 'Summe Listenpreise' : 'List Price Sum',
    null,
  ]);
  rows.push([de ? 'Gesuchte SKU (editierbar)' : 'Lookup SKU (editable)', 'SKU-104', null, 'Hardware', '=COUNTIF(C3:C10,D13)', '=SUMIF(C3:C10,D13,E3:E10)', null]);
  rows.push([de ? 'Produktname (XLOOKUP)' : 'Product Name (XLOOKUP)', `=XLOOKUP(B13,A3:A10,B3:B10,"${de ? 'Nicht gefunden' : 'Not found'}")`, null, 'Software', '=COUNTIF(C3:C10,D14)', '=SUMIF(C3:C10,D14,E3:E10)', null]);
  rows.push([de ? 'Listenpreis (XLOOKUP)' : 'List Price (XLOOKUP)', '=XLOOKUP(B13,A3:A10,E3:E10,0)', null, 'Audio', '=COUNTIF(C3:C10,D15)', '=SUMIF(C3:C10,D15,E3:E10)', null]);
  rows.push([de ? 'Einkaufspreis (INDEX/MATCH)' : 'Unit Cost (INDEX/MATCH)', '=INDEX(D3:D10,MATCH(B13,A3:A10,0))', null, null, null, null, null]);
  rows.push([de ? 'Lagerbestand (VLOOKUP)' : 'Stock Qty (VLOOKUP)', '=VLOOKUP(B13,A3:G10,7,FALSE())', null, null, null, null, null]);

  const styles: Record<string, CellStyle> = { [styleKey(0, 0)]: { bold: true } };
  headerRowStyle(styles, 1, 7, 3);
  for (let r = 2; r <= 9; r++) {
    styles[styleKey(r, 3)] = { numFmt: 'currency' };
    styles[styleKey(r, 4)] = { numFmt: 'currency' };
    styles[styleKey(r, 5)] = { numFmt: 'percent' };
    styles[styleKey(r, 6)] = { numFmt: 'number' };
  }
  headerRowStyle(styles, 11, 6, 4);
  styles[styleKey(11, 1)] = { bold: true, fillColor: 'E3EFE8', align: 'left', borders: { bottom: '1B5E3F' } };
  styles[styleKey(11, 3)] = { bold: true, fillColor: 'E3EFE8', align: 'left', borders: { bottom: '1B5E3F' } };
  styles[styleKey(12, 1)] = { bold: true, fillColor: 'FFF2CC' };
  styles[styleKey(14, 1)] = { numFmt: 'currency', bold: true };
  styles[styleKey(15, 1)] = { numFmt: 'currency' };
  styles[styleKey(16, 1)] = { numFmt: 'number' };
  for (let r = 12; r <= 14; r++) {
    styles[styleKey(r, 4)] = { numFmt: 'number' };
    styles[styleKey(r, 5)] = { numFmt: 'currency' };
  }

  return [
    {
      name: sheetName,
      data: rows,
      colWidths: { 0: 195, 1: 195, 2: 95, 3: 145, 4: 115, 5: 135, 6: 90 },
      styles,
      frozenRows: 2,
    },
  ];
}

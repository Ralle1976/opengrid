import * as XLSX from 'xlsx';
import { xlsxPaneXml } from '../freezePanes';
import type { WorkbookEngine } from '../workbookEngine';
import { injectOdsStylesAndColWidths } from './odsInject';
import { injectOdsMerges } from './odsMerges';
import { injectOdsNames } from './odsNames';
import { injectOdsSettings } from './odsSettings';
import { injectOdsCharts, injectOdsFeatures } from './odsFeatures';
import { injectOdsComments } from './odsComments';
import { injectOdsProtection } from './odsProtection';
import { injectOdsValidations } from './odsValidation';
import { buildSheetJsWorkbook } from './sheetJsWorkbook';
import { injectOdsPivots, injectXlsxPivots } from './pivotXml';
import type { UnsafeSheetCells } from './unsafeCells';
import { injectXlsxCellStyles } from './xlsxStyles';
import {
  injectXlsxAutoFilter,
  injectXlsxCharts,
  injectXlsxConditionalFormats,
} from './xlsxFeatures';
import { injectXlsxNames } from './xlsxNames';
import { injectXlsxPageSetup } from './xlsxPageSetup';
import { injectXlsxValidations } from './xlsxValidation';

/**
 * Writes the frozen band into each sheet's `<sheetView>`, which the library does not do.
 * The band is stored in the sheet's view, so the file keeps its panes when Excel opens it.
 * A sheet that cannot be rewritten keeps the bytes it already has.
 */
export function injectXlsxFrozenPanes(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  const panes = engine
    .getSheets()
    .map((sheet) => xlsxPaneXml({ rows: sheet.frozenRows ?? 0, cols: sheet.frozenCols ?? 0 }));
  if (panes.every((pane) => pane === null)) return bytes;

  try {
    const cfb = XLSX.CFB.read(bytes, { type: 'array' });
    let written = 0;
    panes.forEach((pane, index) => {
      if (!pane) return;
      const path = `xl/worksheets/sheet${index + 1}.xml`;
      const entryIndex = cfb.FullPaths.findIndex(
        (fullPath: string) => fullPath.replace(/^Root Entry\//, '') === path
      );
      const entry = entryIndex === -1 ? null : cfb.FileIndex[entryIndex];
      if (!entry?.content) return;

      const xml = new TextDecoder().decode(
        entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content)
      );
      // A pane is only valid inside a sheetView, and only a self-closing one can be opened here.
      const patched = xml.replace(
        /<sheetView([^>]*?)\/>/,
        (_match: string, attrs: string) => `<sheetView${attrs}>${pane}</sheetView>`
      );
      if (patched === xml) return;

      const encoded = new TextEncoder().encode(patched);
      entry.content = encoded;
      entry.size = encoded.length;
      written++;
    });
    if (written === 0) return bytes;
    return new Uint8Array(XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip' }));
  } catch {
    return bytes;
  }
}

/** A workbook built for a file, and what the file keeps as a text instead of a formula. */
export interface WorkbookFile {
  bytes: Uint8Array<ArrayBuffer>;
  /** The cells whose formula the file carries as text, each sheet's under the name the file gives it. */
  unsafe: UnsafeSheetCells[];
  /** The names of the workbook the file does not carry. */
  unsafeNames: string[];
}

/**
 * Builds the file of a workbook: what the library writes, and what goes into it by hand. What
 * the file keeps as a text comes back with the bytes, for the notice that precedes the download.
 */
export function buildWorkbookFile(
  engine: WorkbookEngine,
  sheetNames: string[],
  format: 'xlsx' | 'ods'
): WorkbookFile {
  const { wb, unsafe } = buildSheetJsWorkbook(engine, sheetNames, format);
  const unsafeNames: string[] = [];

  if (format === 'ods') {
    const rawOds = XLSX.write(wb, { type: 'array', bookType: 'ods', cellStyles: true }) as ArrayBuffer;
    // The frozen band travels in settings.xml, the styles and widths in content.xml.
    const styled = injectOdsStylesAndColWidths(new Uint8Array(rawOds), engine);
    // The merged blocks travel as span counts and covered cells inside content.xml.
    const merged = injectOdsMerges(styled, engine);
    // The rules that hold the cells name every cell they hold, so they go in before anything else rebuilds the rows.
    const validated = injectOdsValidations(merged, engine);
    // The filter of a table and the rules of its cells travel as well.
    const featured = injectOdsFeatures(validated, engine);
    // The charts of a sheet travel in the content of the file.
    const charted = injectOdsCharts(featured, engine);
    // The names travel in the content too: the ones of the workbook behind the tables, the ones of a sheet inside it.
    const named = injectOdsNames(charted, engine, sheetNames, unsafeNames);
    // The definition of a pivot stands on the sheet it writes into, behind everything else of the sheet.
    const pivoted = injectOdsPivots(named, engine);
    // The library writes the notes as annotations and the links as text:a; the author of a note goes in behind it.
    const commented = injectOdsComments(pivoted, engine);
    // Protection travels as table:protected on the table.
    const protected_ = injectOdsProtection(commented, engine);
    return { bytes: injectOdsSettings(protected_, engine), unsafe, unsafeNames };
  }

  // Despite the option's name the library returns an ArrayBuffer, which a byte array's set() ignores.
  const bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx', cellStyles: true }));
  // The library writes only the number format; the rest of the look goes into the file by hand.
  const styled = injectXlsxCellStyles(bytes, engine);
  const panned = injectXlsxFrozenPanes(styled, engine);
  // The filter and the rules of the cells travel as well, in the parts the schema names.
  const filtered = injectXlsxAutoFilter(panned, engine);
  const ruled = injectXlsxConditionalFormats(filtered, engine, sheetNames);
  // The rules that hold the cells go behind the ones that colour them, ahead of the links.
  const validated = injectXlsxValidations(ruled, engine, sheetNames);
  // The names travel in the workbook part, the charts of a sheet in the extension of its worksheet.
  const named = injectXlsxNames(validated, engine, sheetNames, unsafeNames);
  // The page of a sheet travels in its worksheet, its print area as a name of the workbook.
  const paged = injectXlsxPageSetup(named, engine, sheetNames);
  const charted = injectXlsxCharts(paged, engine);
  // The definition of a pivot travels in the extension of the worksheet it writes into.
  // The notes, the links and the protection of a sheet the library writes itself, from the cells and the view.
  return { bytes: injectXlsxPivots(charted, engine), unsafe, unsafeNames };
}

/** The .xlsx of a workbook, for a caller that shows no notice of what the file keeps as a text. */
export function buildXlsxBytes(
  engine: WorkbookEngine,
  sheetNames: string[]
): Uint8Array<ArrayBuffer> {
  return buildWorkbookFile(engine, sheetNames, 'xlsx').bytes;
}

/** The .ods of a workbook, for a caller that shows no notice of what the file keeps as a text. */
export function buildOdsBytes(
  engine: WorkbookEngine,
  sheetNames: string[]
): Uint8Array<ArrayBuffer> {
  return buildWorkbookFile(engine, sheetNames, 'ods').bytes;
}

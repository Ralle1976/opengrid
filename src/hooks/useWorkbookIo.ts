import { useCallback } from 'react';
import { takeOverNames } from '../engine/nameFiles';
import { countKept, keptSheetsOf } from '../engine/io/unsafeCells';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { SheetMeta } from '../types/grid';
import { importRefusal } from './useNotice';

const XLSX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const ODS_MIME_TYPE = 'application/vnd.oasis.opendocument.spreadsheetml';
const CSV_MIME_TYPE = 'text/csv;charset=utf-8';

export interface ImportedWorkbook {
  sheets: SheetMeta[];
  title: string;
  /** The names the file defined that the workbook does not hold now; absent when every name made it. */
  unreadNames?: string[];
  /** The names of the file that were left out because what they stand for reaches out of the workbook; absent when there are none. */
  reachingNames?: string[];
  /** The archive was counted by its declared sizes alone: this platform has no decompressor to count with. */
  reducedProtection?: true;
  /** How many cells the reader kept as text, because a formula of the file would make another program act. */
  keptCells?: number;
}

/** What an export tells of the formulas it kept out of the file, for the notice before the download. */
export interface ExportTold {
  keptCells: number;
  keptNames: string[];
}

/**
 * File import and export. The file parsers refuse what they cannot take, so nothing here throws
 * at the caller: a refusal is reported and the open workbook stays as it is.
 */
export function useWorkbookIo(engine: WorkbookEngine, report: (error: unknown) => void) {
  const importFile = useCallback(
    async (file: File): Promise<ImportedWorkbook | null> => {
      try {
        const [{ parseWorkbookFileAsync }, buffer] = await Promise.all([
          import('../engine/io'),
          file.arrayBuffer(),
        ]);
        const parsed = await parseWorkbookFileAsync(buffer, file.name);
        // Same rule as the sheet name of an imported text table: the file name without any extension.
        const title = file.name.replace(/\.[^.]*$/, '') || file.name;
        // The names go with the sheets: a formula of the file reads them from its first recalculation.
        const names = takeOverNames(parsed);
        const loaded = engine.loadWorkbook(parsed.sheets, names.definedNames);
        // A name the file defined and the workbook does not hold leaves `#NAME?` where it was read.
        const unreadNames = [...names.dropped, ...loaded.refusedNames];
        // The cells the reader kept as text, the archive it counted by its word alone, and the names
        // left out are told together: one notice speaks of everything the file left out.
        const keptCells = countKept(keptSheetsOf(parsed.sheets));
        return {
          sheets: loaded.sheets,
          title,
          ...(unreadNames.length > 0 ? { unreadNames } : {}),
          ...(names.reaching.length > 0 ? { reachingNames: names.reaching } : {}),
          ...(parsed.reducedProtection ? { reducedProtection: true } : {}),
          ...(keptCells > 0 ? { keptCells } : {}),
        };
      } catch (error) {
        report(importRefusal(error));
        return null;
      }
    },
    [engine, report]
  );

  const exportWorkbook = useCallback(
    async (
      kind: 'xlsx' | 'ods',
      sheetNames: string[],
      filename: string,
      tell?: (told: ExportTold) => void
    ) => {
      const mimeType = kind === 'xlsx' ? XLSX_MIME_TYPE : ODS_MIME_TYPE;
      try {
        const io = await import('../engine/io');
        // The file builder says which cells it kept as a text and which names it left out;
        // what it says stands before the download, so the user hears it while the file is made.
        const file = io.buildWorkbookFile(engine, sheetNames, kind);
        tell?.({ keptCells: countKept(file.unsafe), keptNames: file.unsafeNames });
        io.triggerDownload(new Blob([file.bytes], { type: mimeType }), filename);
      } catch (error) {
        report(error);
      }
    },
    [engine, report]
  );

  const exportCsv = useCallback(
    async (sheetIndex: number, filename: string) => {
      try {
        const { buildCsvString, triggerDownload } = await import('../engine/io');
        triggerDownload(new Blob([buildCsvString(engine, sheetIndex)], { type: CSV_MIME_TYPE }), filename);
      } catch (error) {
        report(error);
      }
    },
    [engine, report]
  );

  return { importFile, exportWorkbook, exportCsv };
}

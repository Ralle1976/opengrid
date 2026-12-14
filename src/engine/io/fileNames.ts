import type { WorkbookEngine } from '../workbookEngine';
import { rewriteSheetReferences, uniqueSheetNames } from '../sheetNames';
import { inspectFormula } from './formulaSafety';

/** A name on its way into a file: its sheet by its place among the sheets the file holds. */
export interface FileDefinedName {
  name: string;
  /** The expression with its leading sign, spelled with the names the file gives its sheets. */
  expression: string;
  sheetIndex?: number;
  comment?: string;
}

/**
 * The names the file gives the sheets of the workbook. The library refuses characters it
 * cannot store and names longer than 31 characters, so a sheet may be renamed on the way.
 */
export function fileSheets(sheetNames: string[]): { finalNames: string[]; renames: Map<string, string> } {
  const finalNames = uniqueSheetNames(sheetNames);
  const renames = new Map<string, string>();
  sheetNames.forEach((name, index) => {
    if (name !== finalNames[index]) renames.set(name, finalNames[index]);
  });
  return { finalNames, renames };
}

/**
 * The names of the workbook as a file carries them. A name that still spelled a sheet by
 * the name it had before the file renamed it would point at nothing, so its expression is
 * spelled anew as well, the way the formulas of the cells are.
 *
 * The expression of a name is a formula by another door. One that would make another program
 * act stays out of the file whatever a caller asks for, for the file would carry it on; its
 * name goes to `keptOut`, for the notice that says what the file does not hold.
 */
export function fileNames(
  engine: WorkbookEngine,
  renames: Map<string, string>,
  keptOut: string[] = []
): FileDefinedName[] {
  const names: FileDefinedName[] = [];
  for (const entry of engine.names.list()) {
    const expression = `=${rewriteSheetReferences(entry.expression.replace(/^=/, ''), renames)}`;
    if (!inspectFormula(expression).safe) keptOut.push(entry.name);
    else {
      names.push({
        name: entry.name,
        expression,
        ...(entry.sheetIndex === undefined ? {} : { sheetIndex: entry.sheetIndex }),
        ...(entry.comment ? { comment: entry.comment } : {}),
      });
    }
  }
  return names;
}

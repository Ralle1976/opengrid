import type { ParsedWorkbook } from '../../types/grid';
import { IMPORT_MAX_EXPANDED_BYTES, IMPORT_MAX_EXPANDED_MIB } from '../limits';
import { ImportError, type ImportErrorCode } from './errors';
import { inflateBudget, MAX_PART_BYTES, type RefusedBudget } from './inflateBudget';
import { isZip } from './sniff';
import { parseWorkbookFile } from './workbookImport';

const MIB = 1024 * 1024;

/** What the main thread hands the worker: the bytes of the file and its name. */
export interface ImportTaskRequest {
  /** Tells the answer and its request apart when two files arrive one after the other. */
  id: number;
  filename: string;
  buffer: ArrayBuffer;
}

/** What reading a file found beside the workbook itself. */
export interface ImportNotes {
  /** The archive was checked by its declared sizes alone: this platform has no decompressor to count with. */
  reducedProtection?: true;
}

/** What the worker hands back: the workbook with its names, or why the file was refused. */
export type ImportTaskResult =
  | ({ id: number; ok: true } & ImportNotes & ParsedWorkbook)
  | { id: number; ok: false; code: ImportErrorCode; message: string };

/** A budget's refusal as the caller sees it. Size and integrity refusals name the limits; password refusals say how to open the file. */
function budgetProblem(budget: RefusedBudget, filename: string): ImportError {
  const part = `the part "${budget.part}"`;
  const problems = {
    'zip64-bomb': `"${filename}" is an archive that is spread over several disks, so it was not opened.`,
    'unsupported-method':
      budget.detail === 'password'
        ? `"${filename}" holds ${part}, which is password-protected; remove the password before importing it.`
        : `"${filename}" holds ${part}, which is packed in a way the grid cannot read.`,
    over:
      budget.detail === 'part'
        ? `"${filename}" holds ${part}, which is said to open wider than the ${MAX_PART_BYTES / MIB} MiB opened in one part.`
        : budget.detail === 'total'
          ? `"${filename}" is said to expand to more than the ${IMPORT_MAX_EXPANDED_MIB} MiB opened for one file.`
          : `"${filename}" yields more than ${part} says of itself.`,
    unreadable: `"${filename}" is a damaged archive: ${
      budget.part ? `${part} does not match what the archive says of it` : 'its directory cannot be read'
    }.`,
  };
  const code = budget.reason === 'over' ? 'limit' : 'structure';
  const limits =
    budget.reason === 'over' || budget.reason === 'unreadable'
      ? ` The grid opens at most ${IMPORT_MAX_EXPANDED_MIB} MiB in total and ${MAX_PART_BYTES / MIB} MiB in one part of an archive.`
      : '';
  return new ImportError(code, `${problems[budget.reason]}${limits} The open workbook was not changed.`);
}

/**
 * Reads a file the way every way into the open workbook does. An archive is counted before
 * anything opens it, here where the reading is off the main thread; `parseWorkbookFile` alone
 * asks the directory what it says of itself and stays the door of the tests.
 */
export async function readWorkbookFile(buffer: ArrayBuffer, filename: string): Promise<ParsedWorkbook & ImportNotes> {
  // Only an archive is counted: a legacy workbook, a table of text and a web export have nothing to inflate.
  if (!isZip(new Uint8Array(buffer))) return parseWorkbookFile(buffer, filename);
  const budget = await inflateBudget(new Uint8Array(buffer), IMPORT_MAX_EXPANDED_BYTES);
  if (!budget.ok) throw budgetProblem(budget, filename);
  const workbook = parseWorkbookFile(buffer, filename);
  return budget.counted ? workbook : { ...workbook, reducedProtection: true };
}

/**
 * The work the worker does. It lives here, beside the parser it calls, so that the tests
 * can hold it to the same refusals the main thread would have given the file.
 */
export async function runImportTask(request: ImportTaskRequest): Promise<ImportTaskResult> {
  try {
    return { id: request.id, ok: true, ...(await readWorkbookFile(request.buffer, request.filename)) };
  } catch (error) {
    return {
      id: request.id,
      ok: false,
      // A refusal the parser did not name still reads as a parse failure to the caller.
      code: error instanceof ImportError ? error.code : 'parse',
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

/** The refusal of a worker result, dressed the way a refusal on the main thread would be. */
export function errorFromImportTaskResult(result: Extract<ImportTaskResult, { ok: false }>): Error {
  return new ImportError(result.code, result.message);
}

import type { ParsedWorkbook } from '../../types/grid';
import {
  errorFromImportTaskResult,
  readWorkbookFile,
  type ImportNotes,
  type ImportTaskRequest,
  type ImportTaskResult,
} from './importTask';

interface WaitingParse {
  resolve: (workbook: ParsedWorkbook & ImportNotes) => void;
  reject: (error: Error) => void;
}

let worker: Worker | null = null;
/** Set once the worker proved it cannot run here; every import after that parses in place. */
let workerBroken = false;
let nextId = 0;
const waiting = new Map<number, WaitingParse>();

function raiseWorker(): Worker | null {
  if (workerBroken) return null;
  if (worker) return worker;
  // A page without Worker — a test runner, an old browser — reads the file on the main
  // thread, the way it always did. The import refuses the same either way.
  if (typeof Worker === 'undefined') return null;
  try {
    worker = new Worker(new URL('./importWorker.ts', import.meta.url), { type: 'module' });
  } catch {
    workerBroken = true;
    return null;
  }
  worker.onmessage = (event: MessageEvent) => {
    const result = event.data as ImportTaskResult;
    const pending = waiting.get(result.id);
    if (!pending) return;
    waiting.delete(result.id);
    // The names travel beside the sheets; what the main thread makes of them is its own step.
    if (result.ok) pending.resolve(result);
    else pending.reject(errorFromImportTaskResult(result));
  };
  worker.onerror = () => {
    // Every import still in flight is refused, and the next one is read in place: a worker
    // that cannot start here must not leave the page unable to open a file at all.
    for (const pending of waiting.values()) pending.reject(new Error('The file could not be read.'));
    waiting.clear();
    workerBroken = true;
    worker = null;
  };
  return worker;
}

/**
 * Reads a workbook out of its bytes, in the worker where one exists — the parse of a big
 * file no longer holds the sheet still — and on the main thread where it does not.
 */
export function parseWorkbookFileAsync(
  buffer: ArrayBuffer,
  filename: string
): Promise<ParsedWorkbook & ImportNotes> {
  const w = raiseWorker();
  // The fallback runs a tick later, so a refusal reaches the caller as a rejection and
  // never as a throw out of the call itself. It is the worker's own reading, the counted archive included.
  if (!w) return Promise.resolve().then(() => readWorkbookFile(buffer, filename));
  // The worker side decided first, so the bytes that travel to it are not wanted here anymore.
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    w.postMessage({ id, filename, buffer } satisfies ImportTaskRequest, [buffer]);
  });
}

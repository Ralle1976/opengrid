// Grid limits shared by every data source: file import, paste and single edits.
export const MAX_ROWS = 10_000;
export const MAX_COLUMNS = 256;
export const MAX_CELLS = 100_000;
export const MAX_SHEETS = 100;
// The steps the undo history keeps; the oldest leaves when a new one lands, as in the reference.
export const MAX_UNDO_STEPS = 100;
export const IMPORT_MAX_FILE_MIB = 16;
export const IMPORT_MAX_FILE_BYTES = IMPORT_MAX_FILE_MIB * 1024 * 1024;
// Archives may inflate to far more than their file size; this bounds what the parser has to handle.
export const IMPORT_MAX_EXPANDED_MIB = 64;
export const IMPORT_MAX_EXPANDED_BYTES = IMPORT_MAX_EXPANDED_MIB * 1024 * 1024;

/** Explains why a sheet of the given size is not supported, or returns null when it fits. */
export function sheetSizeProblem(label: string, rows: number, cols: number): string | null {
  if (rows > MAX_ROWS) {
    return `${label} has ${rows} rows, which is more than the ${MAX_ROWS} rows supported per sheet.`;
  }
  if (cols > MAX_COLUMNS) {
    return `${label} has ${cols} columns, which is more than the ${MAX_COLUMNS} columns supported per sheet.`;
  }
  if (rows * cols > MAX_CELLS) {
    return `${label} has ${rows * cols} cells, which is more than the ${MAX_CELLS} cells supported per sheet.`;
  }
  return null;
}

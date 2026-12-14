/**
 * scripts/lib/reference.mjs — a second opinion outside the browser: HyperFormula in Node evaluates
 * the raw inputs the app shows, and every text the grid renders has to agree with it.
 *
 * parseUserInput and the display comparison follow src/engine/address.ts closely enough to compare.
 */
import { HyperFormula } from 'hyperformula';
import XLSX from 'xlsx';

const ERROR_PREFIX = 'Formula error: ';

/** The app stores a numeric or boolean text as that value; everything else stays text, "=" makes a formula. */
export function parseUserInput(raw) {
  if (raw === '') return null;
  if (raw.startsWith('=')) return raw;
  const upper = raw.trim().toUpperCase();
  if (upper === 'TRUE') return true;
  if (upper === 'FALSE') return false;
  const trimmed = raw.trim();
  return /^-?\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : raw;
}

/**
 * A workbook for the reference engine, filled the way the app fills its own. A sheet is addressed
 * by its name or by its engine sheet id.
 */
export function buildReference(sheets) {
  const hf = HyperFormula.buildEmpty({ licenseKey: 'gpl-v3' });
  for (const { name, rows } of sheets) {
    const id = hf.getSheetId(hf.addSheet(name));
    if (rows.length > 0) hf.setSheetContent(id, rows.map((line) => line.map(parseUserInput)));
  }
  return {
    sheet: (name) => hf.getSheetId(name),
    addSheet: (name) => hf.getSheetId(hf.addSheet(name)),
    valueAt: (sheet, row, col) => hf.getCellValue({ sheet, row, col }),
    set: (sheet, row, col, raw) => hf.setCellContents({ sheet, row, col }, [[parseUserInput(raw)]]),
    destroy: () => hf.destroy(),
  };
}

/** The number a formatted cell text stands for, with the rounding its decimals allow; null for text. */
function parseDisplay(text) {
  const match = /^(-?)(\$?)([\d,]+(?:\.\d+)?)(%)?$/.exec(text);
  if (!match) return null;
  const digits = match[3].replace(/,/g, '');
  const decimals = (digits.split('.')[1] ?? '').length;
  const value = Number(`${match[1]}${digits}`) / (match[4] ? 100 : 1);
  const tolerance = match[2] ? 0.5 / 10 ** decimals : match[4] ? 0.005 / 10 ** decimals : 1e-6;
  return { value, tolerance };
}

/** Why a rendered cell text and a reference value disagree; null when they say the same thing. */
export function displayMismatch(text, value) {
  const shown = text.startsWith(ERROR_PREFIX) ? text.slice(ERROR_PREFIX.length) : text;
  if (value === null || value === undefined) {
    return shown === '' ? null : `expected an empty cell, shows "${shown}"`;
  }
  if (typeof value === 'object') {
    return shown === value.value ? null : `expected ${value.value}, shows "${shown}"`;
  }
  if (typeof value === 'number') {
    const parsed = parseDisplay(shown);
    if (!parsed) return `expected ${value}, shows "${shown}"`;
    return Math.abs(parsed.value - value) <= parsed.tolerance + 1e-9
      ? null
      : `expected ${value}, shows "${shown}"`;
  }
  const expected = typeof value === 'boolean' ? String(value).toUpperCase() : String(value);
  return shown === expected ? null : `expected "${expected}", shows "${shown}"`;
}

/** A1-style address for the first 26 columns. */
export const address = (row, col) => `${String.fromCharCode(65 + col)}${row + 1}`;

/** Every cell of a rectangle against the reference; returns the disagreements as "B3: …" lines. */
export function disagreements(texts, reference, sheet, rows, cols) {
  const problems = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const text = texts[r]?.[c];
      if (text === undefined) {
        problems.push(`${address(r, c)}: the grid has not rendered this row`);
        continue;
      }
      const why = displayMismatch(text, reference.valueAt(sheet, r, c));
      if (why) problems.push(`${address(r, c)}: ${why}`);
    }
  }
  return problems;
}

/** The CSV export of a rectangle: its evaluated values, one line per row, no quoting rules of its own. */
export function csvOf(reference, sheet, rows, cols) {
  const lines = [];
  for (let r = 0; r < rows; r++) {
    const line = [];
    for (let c = 0; c < cols; c++) {
      const value = reference.valueAt(sheet, r, c);
      if (value === null || value === undefined) line.push('');
      else if (typeof value === 'boolean') line.push(String(value).toUpperCase());
      else line.push(String(value));
    }
    lines.push(line.join(','));
  }
  return `${lines.join('\n')}\n`;
}

function rowsOf(sheet) {
  const last = XLSX.utils.decode_range(sheet['!ref']);
  return Array.from({ length: last.e.r + 1 }, (_, r) =>
    Array.from({ length: last.e.c + 1 }, (_, c) => {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      if (!cell) return '';
      return cell.f ? `=${cell.f}` : String(cell.v ?? '');
    })
  );
}

/** Raw inputs of a workbook read back from a file: formulas keep their "=", values become text. */
export function rawInputsFromWorkbook(book) {
  return book.SheetNames.map((name) => ({ name, rows: rowsOf(book.Sheets[name]) }));
}

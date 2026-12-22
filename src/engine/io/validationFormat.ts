// How a validation rule spells its list and its bounds in the grid, and how the two
// file formats spell them. The grid keeps a list the user typed as its bare text and a
// day as its date; a file wants the entries in quotes and the day as a count of days.

import { parseDateInput, serialToIsoDate } from '../dateFormat';
import { rewriteSheetReferences } from '../sheetNames';
import { listSource } from '../validation';
import type { ValidationRule, ValidationType } from '../../types/validation';
import type { FormulaLocale } from '../formulaLocale';

// Every entry in quotes, a quote inside an entry written twice: the way a file spells a list.
const QUOTED_LIST = /^"(?:[^"]|"")*"(?:\s*,\s*"(?:[^"]|"")*")*$/;
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

/**
 * The list as the grid keeps it: the bare entries, unless one of them holds a comma -
 * then the file's spelling stays, for the bare text could not tell such entries apart.
 */
export function listFromFile(text: string): string {
  const trimmed = text.trim();
  if (!QUOTED_LIST.test(trimmed)) return trimmed;
  const entries = trimmed.slice(1, -1).split(/"\s*,\s*"/).map((entry) => entry.replace(/""/g, '"'));
  // A single quoted string (`"alpha,beta,gamma"`) is Excel's outer-quoted literal list, not a multi-entry quoted list with embedded commas.
  return entries.length > 1 && entries.some((entry) => entry.includes(',')) ? trimmed : entries.join(',');
}

/**
 * The list as a file spells it: a typed list in quotes, a list a file spelled as it
 * came, and a range or a formula the way a formula writes it - under the names the
 * file gives its sheets.
 */
export function listToFile(rule: ValidationRule, renames: ReadonlyMap<string, string>): string {
  const text = rule.formula1.trim();
  if (text.startsWith('=') || listSource(rule)) {
    return rewriteSheetReferences(text.replace(/^=/, ''), renames as Map<string, string>);
  }
  if (QUOTED_LIST.test(text)) return text;
  return text
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '')
    .map((entry) => `"${entry.replace(/"/g, '""')}"`)
    .join(',');
}

/**
 * The bound as the grid keeps it: a number as it is, a text in its quotes, a day as
 * its date, and anything else as a formula with its `=` in front.
 */
export function boundFromFile(text: string, type: ValidationType): string {
  const body = text.trim();
  if (!body) return body;
  if (type === 'date') {
    // The text document may name a day the way a formula does; a number is a count of days.
    const day = /^date\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(body);
    if (day) {
      return `${day[1].padStart(4, '0')}-${day[2].padStart(2, '0')}-${day[3].padStart(2, '0')}`;
    }
    if (NUMBER.test(body)) {
      const serial = Number(body);
      if (Number.isFinite(serial) && serial >= 0) return serialToIsoDate(serial);
    }
  }
  if (NUMBER.test(body) || (body.startsWith('"') && body.endsWith('"'))) return body;
  return `=${body}`;
}

/**
 * The bound as a file spells it: a formula without its `=`, a day as its count of days,
 * and a number or a text as it is.
 */
export function boundToFile(
  text: string,
  type: ValidationType,
  locale: FormulaLocale,
  renames: ReadonlyMap<string, string>
): string {
  const body = text.trim();
  if (!body) return body;
  if (body.startsWith('=')) return rewriteSheetReferences(body.slice(1), renames as Map<string, string>);
  if (type === 'date') {
    const serial = parseDateInput(body, locale);
    if (serial !== null) return String(serial);
  }
  return body;
}

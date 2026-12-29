import type { ValidationRule } from '../../types/validation';
import { MAX_ROWS } from '../limits';
import { isSafeValidationRule } from '../validation';
import type { WorkbookEngine } from '../workbookEngine';
import { fileNames, fileSheets } from './fileNames';
import { editOdsTables, rewriteOdsContent } from './odsContent';
import { sheetInOdfAddress } from './odsFormula';
import { odsCondition, type OdsRuleContext } from './validationOdsFormat';
import { escapeXmlText, getXmlAttr } from './xml';

/**
 * Puts the validation rules of every sheet into the .ods. The format keeps a rule as
 * one named definition in front of the tables, and a name on every cell the rule holds;
 * the library writes neither. So the rows a rule reaches are rebuilt with the name on each
 * of their cells, and a rule that reaches past the last row of the file gets its rows written
 * for it. Rows behind the same marks are one band the format repeats, so rules over whole
 * columns cost as many elements as the marks change, not one per row.
 */

/** The cells of a sheet a rule marks: for every row that holds one, the name on each of its columns. */
interface MarkPlan {
  rows: Map<number, (string | undefined)[]>;
  lastRow: number;
}

const ROW_RE = /<table:table-row\b([^>]*?)\/>|<table:table-row\b([^>]*)>([\s\S]*?)<\/table:table-row>/g;
const CELL_RE = /<table:(table-cell|covered-table-cell)\b([^>]*?)(\/>|>[\s\S]*?<\/table:\1>)/g;
const REPEAT = /\s*table:number-columns-repeated="[^"]*"/g;
const ROW_REPEAT = /\s*table:number-rows-repeated="[^"]*"/g;

interface RowTemplate {
  attrs: string;
  cells: string;
  selfClosing: boolean;
}

const repeatOf = (attrs: string): number =>
  Number(getXmlAttr(attrs, 'table:number-columns-repeated') ?? '1') || 1;

/** The marks of a sheet's rules. Where rules overlap, the first of them holds the cell, as the grid reads it. */
function planMarks(rules: readonly ValidationRule[], nameOf: (index: number) => string): MarkPlan {
  const lastCol = Math.max(-1, ...rules.map((rule) => rule.maxCol));
  const lastRow = Math.min(MAX_ROWS - 1, Math.max(-1, ...rules.map((rule) => rule.maxRow)));
  const rows = new Map<number, (string | undefined)[]>();
  // The marks of the row before, when it had any: a row marked the same shares them and is written in its band.
  let before: (string | undefined)[] | undefined;
  for (let row = 0; row <= lastRow; row++) {
    const names: (string | undefined)[] = new Array(lastCol + 1).fill(undefined);
    rules.forEach((rule, index) => {
      if (row < rule.minRow || row > rule.maxRow) return;
      for (let col = rule.minCol; col <= rule.maxCol; col++) names[col] ??= nameOf(index);
    });
    if (!names.some((name) => name !== undefined)) {
      before = undefined;
      continue;
    }
    const prior = before;
    const marks = prior !== undefined && names.every((name, col) => name === prior[col]) ? prior : names;
    rows.set(row, marks);
    before = marks;
  }
  return { rows, lastRow: rows.size === 0 ? -1 : Math.max(...rows.keys()) };
}

/** Writes the columns of one run of equal names and answers where the run ends. */
function emitRun(
  parts: string[],
  start: number,
  count: number,
  names: readonly (string | undefined)[],
  element: (name: string | undefined, length: number) => string
): number {
  let at = start;
  const end = start + count;
  while (at < end) {
    const name = names[at];
    let stop = at + 1;
    while (stop < end && names[stop] === name) stop++;
    parts.push(element(name, stop - at));
    at = stop;
  }
  return at;
}

const markAttr = (name: string | undefined): string =>
  name === undefined ? '' : ` table:content-validation-name="${name}"`;
const repeatAttr = (length: number): string =>
  length > 1 ? ` table:number-columns-repeated="${length}"` : '';
const rowsRepeat = (length: number): string =>
  length > 1 ? ` table:number-rows-repeated="${length}"` : '';
const plainRow = (length: number, template: RowTemplate | null): string => {
  const repeat = rowsRepeat(length);
  if (!template || (template.selfClosing && template.attrs === '')) {
    return `<table:table-row${repeat}/>`;
  }
  if (template.selfClosing) return `<table:table-row${template.attrs}${repeat}/>`;
  return `<table:table-row${template.attrs}${repeat}>${template.cells}</table:table-row>`;
};

/** One row, or a band of `length` equal ones, with the marks of its cells; a row the file holds keeps every cell it had. */
function markRow(attrs: string, names: readonly (string | undefined)[], cells: string, length = 1): string {
  const parts: string[] = [];
  let col = 0;
  for (const match of cells.matchAll(CELL_RE)) {
    const [whole, kind, cellAttrs, open] = match;
    const repeat = repeatOf(cellAttrs);
    const bare = cellAttrs.replace(REPEAT, '');
    col = emitRun(parts, col, repeat, names, (name, length) =>
      name === undefined && length === repeat
        ? whole
        : `<table:${kind}${bare}${markAttr(name)}${repeatAttr(length)}${open}`
    );
  }
  // What the row does not reach is filled up to the last column a rule names.
  emitRun(parts, col, names.length - col, names, (name, length) => `<table:table-cell${markAttr(name)}${repeatAttr(length)}/>`);
  return `<table:table-row${attrs}${rowsRepeat(length)}>${parts.join('')}</table:table-row>`;
}

/** The rows from one up to another: those a rule reaches are written out and marked, the rest stay one band. */
function bandRows(plan: MarkPlan, from: number, to: number, template: RowTemplate | null): string {
  let out = '';
  let at = from;
  const rowAttrs = template?.attrs ?? '';
  const rowCells = template?.cells ?? '';
  const stop = Math.min(to, plan.lastRow + 1);
  for (let row = from; row < stop; row++) {
    const names = plan.rows.get(row);
    if (!names) continue;
    if (row > at) out += plainRow(row - at, template);
    // The row the file already holds keeps its cells; one written for a rule starts out empty.
    // Rows behind the same marks, within one band of the file, are one band of the format.
    let end = row + 1;
    while (end < stop && plan.rows.get(end) === names) end += 1;
    out += markRow(rowAttrs, names, rowCells, end - row);
    at = end;
    row = end - 1;
  }
  if (to > at) out += plainRow(to - at, template);
  return out;
}

/** The rows of a table, the ones a rule reaches marked; the rows of a repeated band it does not reach stay one band. */
function markTableBody(body: string, plan: MarkPlan): string {
  const parts: string[] = [];
  let row = 0;
  let last = 0;
  for (const match of body.matchAll(ROW_RE)) {
    parts.push(body.slice(last, match.index));
    last = match.index + match[0].length;
    const attrs = match[1] ?? match[2];
    const repeat = Number(getXmlAttr(attrs, 'table:number-rows-repeated') ?? '1') || 1;
    const scanEnd = Math.min(row + repeat, plan.lastRow + 1);
    let reaches = false;
    for (let at = row; at < scanEnd && !reaches; at++) reaches = plan.rows.has(at);
    if (!reaches) parts.push(match[0]);
    else {
      const template: RowTemplate = {
        attrs: attrs.replace(ROW_REPEAT, ''),
        cells: match[3] ?? '',
        selfClosing: match[2] === undefined,
      };
      parts.push(bandRows(plan, row, row + repeat, template));
    }
    row += repeat;
  }

  // A rule that reaches past the last row of the file still needs its rows in the file, behind the ones there are
  // and ahead of what the schema names after the rows.
  const tail = body.slice(last);
  const behind = tail.search(/<table:(?:named-expressions|data-pilot-tables?)\b/);
  const cut = behind === -1 ? tail.length : behind;
  return parts.join('') + tail.slice(0, cut) + bandRows(plan, row, plan.lastRow + 1, null) + tail.slice(cut);
}

/** One rule as the format defines it. The word of its alert is spelled the way the format spells it. */
function definitionXml(rule: ValidationRule, name: string, context: OdsRuleContext): string {
  const alert =
    rule.errorStyle === 'warning' ? 'warning' : rule.errorStyle === 'info' ? 'information' : 'stop';
  const title = (text: string | undefined): string => (text ? ` table:title="${escapeXmlText(text)}"` : '');
  const paragraph = (text: string): string => `<text:p>${escapeXmlText(text)}</text:p>`;
  return (
    `<table:content-validation table:name="${name}" table:condition="${escapeXmlText(odsCondition(rule, context))}"` +
    (rule.allowBlank ? ' table:allow-empty-cell="true"' : '') +
    (rule.type === 'list' ? ` table:display-list="${rule.hideDropdown ? 'none' : 'unsorted'}"` : '') +
    ` table:base-cell-address="${escapeXmlText(`${sheetInOdfAddress(context.sheet)}.$A$1`)}">` +
    (rule.prompt || rule.promptTitle
      ? `<table:help-message table:display="true"${title(rule.promptTitle)}>${rule.prompt ? paragraph(rule.prompt) : ''}</table:help-message>`
      : '') +
    `<table:error-message table:display="true" table:message-type="${alert}"${title(rule.errorTitle)}` +
    (rule.error ? `>${paragraph(rule.error)}</table:error-message>` : '/>') +
    '</table:content-validation>'
  );
}

/** Puts the validation rules of every sheet into the .ods; a file without any keeps its bytes. */
export function injectOdsValidations(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  const rulesOf = sheets.map((sheet) =>
    (sheet.validations ?? []).filter((rule) => isSafeValidationRule(rule, { inOds: true }))
  );
  if (!rulesOf.some((rules) => rules.length > 0)) return bytes;

  const { renames } = fileSheets(sheets.map((sheet) => sheet.name));
  const keys = new Set(fileNames(engine, renames, []).map((entry) => entry.name.toLowerCase()));
  const plans: MarkPlan[] = [];
  const definitions: string[] = [];
  let next = 1;
  sheets.forEach((sheet, index) => {
    const context: OdsRuleContext = {
      sheet: sheet.name,
      renames,
      isName: (word) => keys.has(word.toLowerCase()),
    };
    const first = next;
    plans.push(planMarks(rulesOf[index], (rule) => `og_val${first + rule}`));
    definitions.push(...rulesOf[index].map((rule, at) => definitionXml(rule, `og_val${first + at}`, context)));
    next += rulesOf[index].length;
  });

  return rewriteOdsContent(bytes, (xml) => {
    const marked = editOdsTables(xml, (index, attrs, body) => {
      const plan = plans[index];
      // A rule that names a cell the format cannot spell has no definition, and marks nothing.
      return !plan || plan.lastRow < 0 ? null : `<table:table${attrs}>${markTableBody(body, plan)}</table:table>`;
    });
    // A block another hand wrote into the content gives way to this one.
    const cleaned = marked.replace(
      /<table:content-validations\b[^>]*\/>|<table:content-validations\b[^>]*>[\s\S]*?<\/table:content-validations>/,
      ''
    );
    // The definitions stand behind what the schema names before them, in front of the tables.
    const at = cleaned.search(/<table:table(?=[\s>])/);
    if (at === -1) return null;
    return cleaned.slice(0, at) + `<table:content-validations>${definitions.join('')}</table:content-validations>` + cleaned.slice(at);
  });
}

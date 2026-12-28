import type { ValidationOperator, ValidationRule, ValidationType } from '../../types/validation';
import { colLabelToIndex, formatCellRef } from '../address';
import type { WorkbookEngine } from '../workbookEngine';
import type { FormulaLocale } from '../formulaLocale';
import { isSafeValidationRule } from '../validation';
import { fileSheets } from './fileNames';
import { inspectFormula } from './formulaSafety';
import { boundFromFile, boundToFile, listFromFile, listToFile } from './validationFormat';
import { rewritePackage } from './xlsxFeatures';
import { decodeXmlEntities, escapeXmlText, getXmlAttr } from './xml';

/**
 * The validation rules of the sheets as an .xlsx spells them: a block of rules behind
 * the cells, each naming the cells it holds. The library writes none of them, so the
 * package is opened, the worksheet parts are rewritten and the package is closed again.
 */

const OPERATOR_XML: Record<ValidationOperator, string> = {
  between: 'between',
  notBetween: 'notBetween',
  equal: 'equal',
  notEqual: 'notEqual',
  greaterThan: 'greaterThan',
  lessThan: 'lessThan',
  greaterOrEqual: 'greaterThanOrEqual',
  lessOrEqual: 'lessThanOrEqual',
};

const TYPES: readonly ValidationType[] = ['list', 'whole', 'decimal', 'date', 'textLength'];
const QUOTED_LIST = /^"(?:[^"]|"")*"(?:\s*,\s*"(?:[^"]|"")*")*$/;

const decodeEntry = (content: ArrayBuffer | Uint8Array): string =>
  new TextDecoder().decode(content instanceof Uint8Array ? content : new Uint8Array(content));

/** One rule as the format spells it; the cells it holds lie on its own sheet. */
export function dataValidationXml(
  rule: ValidationRule,
  locale: FormulaLocale,
  renames: ReadonlyMap<string, string>
): string {
  if (!isSafeValidationRule(rule)) return '';
  const word = (name: string, value: string | undefined): string =>
    value ? `${name}="${escapeXmlText(value)}"` : '';
  // The format spells its gentlest alert "information".
  const alert =
    rule.errorStyle === 'warning' ? 'warning' : rule.errorStyle === 'info' ? 'information' : 'stop';
  const attrs = [
    `type="${rule.type}"`,
    rule.type === 'list' ? '' : ` operator="${OPERATOR_XML[rule.operator ?? 'between']}"`,
    rule.allowBlank ? ' allowBlank="1"' : '',
    // The switch of the format counts the other way round: set, it hides the arrow.
    rule.hideDropdown ? ' showDropDown="1"' : '',
    rule.prompt || rule.promptTitle ? ' showInputMessage="1"' : '',
    word(' promptTitle', rule.promptTitle),
    word(' prompt', rule.prompt),
    ` showErrorMessage="1" errorStyle="${alert}"`,
    word(' errorTitle', rule.errorTitle),
    word(' error', rule.error),
  ]
    .filter(Boolean)
    .join('');
  const formula = (tag: 'formula1' | 'formula2', text: string): string =>
    `<${tag}>${escapeXmlText(text)}</${tag}>`;
  const bound = (tag: 'formula1' | 'formula2', text: string): string =>
    formula(tag, boundToFile(text, rule.type, locale, renames));
  const first =
    rule.type === 'list' ? formula('formula1', listToFile(rule, renames)) : bound('formula1', rule.formula1);
  const twoSided = rule.operator === 'between' || rule.operator === 'notBetween';
  const second =
    rule.type !== 'list' && (rule.formula2 !== undefined || twoSided)
      ? bound('formula2', rule.formula2 ?? rule.formula1)
      : '';
  const sqref = `${formatCellRef(rule.minRow, rule.minCol)}:${formatCellRef(rule.maxRow, rule.maxCol)}`;
  return `<dataValidation ${attrs} sqref="${sqref}">${first}${second}</dataValidation>`;
}

/**
 * The place the rules of a sheet go: behind the conditional formatting and its merges,
 * ahead of everything the schema names after them.
 */
export function insertDataValidations(xml: string, block: string): string {
  // A block another hand wrote into the part gives way to this one.
  const next = xml.replace(/<dataValidations\b[^>]*\/>|<dataValidations\b[^>]*>[\s\S]*?<\/dataValidations>/, '');
  const afterRules = next.lastIndexOf('</conditionalFormatting>');
  const afterMerges = afterRules === -1 ? /<\/mergeCells>/.exec(next) : null;
  if (afterRules !== -1) {
    const at = afterRules + '</conditionalFormatting>'.length;
    return next.slice(0, at) + block + next.slice(at);
  }
  if (afterMerges) {
    const at = afterMerges.index + afterMerges[0].length;
    return next.slice(0, at) + block + next.slice(at);
  }
  const markers = [
    '<hyperlinks',
    '<printOptions',
    '<pageMargins',
    '<pageSetup',
    '<headerFooter',
    '<rowBreaks',
    '<colBreaks',
    '<customProperties',
    '<cellWatches',
    '<ignoredErrors',
    '<drawing',
    '</worksheet>',
  ];
  let at = next.length;
  for (const marker of markers) {
    const found = next.indexOf(marker);
    if (found !== -1 && found < at) at = found;
  }
  return next.slice(0, at) + block + next.slice(at);
}

/** Puts the validation rules of every sheet into the .xlsx. */
export function injectXlsxValidations(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine,
  sheetNames?: string[]
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  const safePerSheet = sheets.map((sheet) => (sheet.validations ?? []).filter((rule) => isSafeValidationRule(rule)));
  if (!safePerSheet.some((rules) => rules.length > 0)) return bytes;
  const { renames } = fileSheets(sheetNames ?? sheets.map((sheet) => sheet.name));
  const locale = engine.getLocale();
  return rewritePackage(bytes, (part, write) => {
    let written = 0;
    sheets.forEach((_sheet, index) => {
      const rules = safePerSheet[index];
      if (rules.length === 0) return;
      const block = `<dataValidations count="${rules.length}">${rules
        .map((rule) => dataValidationXml(rule, locale, renames))
        .join('')}</dataValidations>`;
      const entry = part(`xl/worksheets/sheet${index + 1}.xml`);
      if (!entry?.content) return;
      const xml = decodeEntry(entry.content);
      const patched = insertDataValidations(xml, block);
      if (patched === xml) return;
      write(entry, patched);
      written++;
    });
    return written > 0;
  });
}

const REF = /^\$?([A-Za-z]+)\$?(\d+)$/;

function cellOf(ref: string): { row: number; col: number } | null {
  const match = REF.exec(ref.trim());
  if (!match) return null;
  const row = Number(match[2]) - 1;
  const col = colLabelToIndex(match[1]);
  return row >= 0 && col >= 0 ? { row, col } : null;
}

/** The rectangle of one range of a `sqref`; a lone address is a range of one cell. */
function refRect(sqref: string): { minRow: number; maxRow: number; minCol: number; maxCol: number } | null {
  const [first, last] = sqref.split(':');
  const from = cellOf(first);
  const to = cellOf(last ?? first);
  if (!from || !to) return null;
  return {
    minRow: Math.min(from.row, to.row),
    maxRow: Math.max(from.row, to.row),
    minCol: Math.min(from.col, to.col),
    maxCol: Math.max(from.col, to.col),
  };
}

/**
 * The validation rules of a worksheet part. A rule that names several ranges is one
 * rule per range, in the order of the part, so the first of them holds an overlapping
 * cell - the way the format reads it.
 */
export function parseXlsxValidations(sheetXml: string): ValidationRule[] {
  const rules: ValidationRule[] = [];
  for (const match of sheetXml.matchAll(/<dataValidation\b([^>]*?)(?:\/>|>([\s\S]*?)<\/dataValidation>)/g)) {
    const attrs = match[1];
    const body = match[2] ?? '';
    const type = getXmlAttr(attrs, 'type') as ValidationType;
    if (!TYPES.includes(type)) continue;
    const first = decodeXmlEntities(/<formula1>([\s\S]*?)<\/formula1>/.exec(body)?.[1] ?? '');
    if (!first.trim()) continue;
    const second = decodeXmlEntities(/<formula2>([\s\S]*?)<\/formula2>/.exec(body)?.[1] ?? '');
    const list = type === 'list';
    const operator = list ? undefined : (getXmlAttr(attrs, 'operator') as ValidationOperator);
    const twoSided = operator === 'between' || operator === 'notBetween';
    // Screen formula expressions against C2 before taking over a validation rule from a file.
    if (list) {
      if (!QUOTED_LIST.test(first.trim()) && !inspectFormula(first).safe) continue;
    } else {
      if (!inspectFormula(first).safe) continue;
      if (twoSided && second.trim() && !inspectFormula(second).safe) continue;
    }
    const shown = (name: string): boolean => ['1', 'true'].includes(getXmlAttr(attrs, name) ?? '');
    // The switch of the format counts the other way round: set, it hides the arrow.
    const spelled = getXmlAttr(attrs, 'errorStyle');
    // A rule whose alert a file turned off comes over as a warning: the value stands, as it did there.
    const errorStyle = !shown('showErrorMessage')
      ? 'warning'
      : spelled === 'warning'
      ? 'warning'
      : spelled === 'information'
        ? 'info'
        : 'stop';
    const prompt = shown('showInputMessage');
    for (const sqref of (getXmlAttr(attrs, 'sqref') ?? '').split(/\s+/)) {
      const rect = refRect(sqref);
      if (!rect) continue;
      rules.push({
        ...rect,
        type,
        ...(operator && OPERATOR_XML[operator] ? { operator } : {}),
        formula1: list ? listFromFile(first) : boundFromFile(first, type),
        ...(twoSided && second.trim() ? { formula2: boundFromFile(second, type) } : {}),
        ...(shown('allowBlank') ? { allowBlank: true } : {}),
        ...(shown('showDropDown') ? { hideDropdown: true } : {}),
        ...(prompt && getXmlAttr(attrs, 'promptTitle') ? { promptTitle: getXmlAttr(attrs, 'promptTitle') } : {}),
        ...(prompt && getXmlAttr(attrs, 'prompt') ? { prompt: getXmlAttr(attrs, 'prompt') } : {}),
        errorStyle,
        ...(getXmlAttr(attrs, 'errorTitle') ? { errorTitle: getXmlAttr(attrs, 'errorTitle') } : {}),
        ...(getXmlAttr(attrs, 'error') ? { error: getXmlAttr(attrs, 'error') } : {}),
      });
    }
  }
  return rules;
}

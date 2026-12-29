import type { ValidationRule } from '../../types/validation';
import { MAX_CELLS, MAX_COLUMNS, MAX_ROWS } from '../limits';
import { ODS_TABLE } from './odsContent';
import { ImportError } from './errors';
import { parseOdsCondition } from './validationOdsFormat';
import { decodeXmlEntities, getXmlAttr, parseOdfRepeat } from './xml';

/**
 * The validation rules of every sheet of an .ods, keyed by the name of the sheet. The
 * format keeps a rule as one named definition in front of the tables and a name on
 * every cell the rule holds, so the cells of a name are read back into the rectangles
 * they lie in. A rule the grid has no spelling for, and a cell of no definition, are
 * left out.
 */

type RuleFields = Omit<ValidationRule, 'minRow' | 'maxRow' | 'minCol' | 'maxCol'>;
interface Run {
  minRow: number;
  maxRow: number;
  from: number;
  to: number;
}

const ROW_RE = /<table:table-row\b([^>]*?)\/>|<table:table-row\b([^>]*)>([\s\S]*?)<\/table:table-row>/g;
const CELL_RE = /<table:(?:table-cell|covered-table-cell)\b([^>]*?)(?:\/>|>[\s\S]*?<\/table:[a-z-]*cell>)/g;

/** The words of a message of the format: a line break stays one, the markup around them goes. */
function messageText(xml: string): string {
  return decodeXmlEntities(xml.replace(/<text:line-break\/>/g, '\n').replace(/<[^>]+>/g, '')).trim();
}

/** The words of a message and its title; `undefined` where the file says nothing to show. */
function messageOf(body: string, tag: string): { title?: string; text?: string } | undefined {
  const match = new RegExp(`<table:${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</table:${tag}>)`).exec(body);
  if (!match || getXmlAttr(match[1], 'table:display') === 'false') return undefined;
  const title = getXmlAttr(match[1], 'table:title');
  const text = messageText(match[2] ?? '');
  return title || text ? { ...(title ? { title } : {}), ...(text ? { text } : {}) } : undefined;
}

/** A definition without its cells. An alert a file turned off lets the value stand, as a warning does. */
function definitionFields(attrs: string, body: string): RuleFields | null {
  const parsed = parseOdsCondition(getXmlAttr(attrs, 'table:condition') ?? '');
  if (!parsed) return null;
  const alert = /<table:error-message\b[^>]*>/.exec(body)?.[0] ?? '';
  const help = messageOf(body, 'help-message');
  const error = messageOf(body, 'error-message');
  const style = getXmlAttr(alert, 'table:message-type');
  const alertShown = alert !== '' && getXmlAttr(alert, 'table:display') !== 'false';
  return {
    ...parsed,
    ...(getXmlAttr(attrs, 'table:allow-empty-cell') === 'true' ? { allowBlank: true } : {}),
    ...(getXmlAttr(attrs, 'table:display-list') === 'none' ? { hideDropdown: true } : {}),
    ...(help ? { ...(help.title ? { promptTitle: help.title } : {}), ...(help.text ? { prompt: help.text } : {}) } : {}),
    errorStyle: !alertShown || style === 'warning' ? 'warning' : style === 'information' ? 'info' : 'stop',
    ...(error ? { ...(error.title ? { errorTitle: error.title } : {}), ...(error.text ? { error: error.text } : {}) } : {}),
  };
}

/** The cells of a table that carry one of the names, kept as row bands so repeated rows stay compact. */
function markedRuns(body: string, sheetName: string): Map<string, Run[]> {
  const runs = new Map<string, Run[]>();
  let row = 0;
  let totalRuns = 0;
  for (const tableRow of body.matchAll(ROW_RE)) {
    if (row >= MAX_ROWS) break;
    const repeat = Math.min(
      parseOdfRepeat(getXmlAttr(tableRow[1] ?? tableRow[2], 'table:number-rows-repeated')),
      MAX_ROWS - row
    );
    const cells = tableRow[3] ?? '';
    if (cells.includes('table:content-validation-name')) {
      let col = 0;
      for (const cell of cells.matchAll(CELL_RE)) {
        if (col >= MAX_COLUMNS) break;
        const count = Math.min(
          parseOdfRepeat(getXmlAttr(cell[1], 'table:number-columns-repeated')),
          MAX_COLUMNS - col
        );
        const name = getXmlAttr(cell[1], 'table:content-validation-name');
        if (name) {
          if (totalRuns >= MAX_CELLS) {
            throw new ImportError(
              'limit',
              `Sheet "${sheetName}" has more than the ${MAX_CELLS} cells supported per sheet. The open workbook was not changed.`
            );
          }
          const list = runs.get(name) ?? [];
          list.push({ minRow: row, maxRow: row + repeat - 1, from: col, to: col + count - 1 });
          totalRuns++;
          runs.set(name, list);
        }
        col += count;
      }
    }
    row += repeat;
  }
  return runs;
}

/** The runs of one name joined into rectangles: bands of equal columns become one block. */
function rectanglesOf(runs: Run[]): Pick<ValidationRule, 'minRow' | 'maxRow' | 'minCol' | 'maxCol'>[] {
  const rects: Pick<ValidationRule, 'minRow' | 'maxRow' | 'minCol' | 'maxCol'>[] = [];
  const sorted = [...runs].sort((a, b) => a.from - b.from || a.to - b.to || a.minRow - b.minRow);
  for (const run of sorted) {
    const last = rects[rects.length - 1];
    if (last && last.minCol === run.from && last.maxCol === run.to && last.maxRow >= run.minRow - 1) {
      last.maxRow = Math.max(last.maxRow, run.maxRow);
    } else {
      rects.push({ minRow: run.minRow, maxRow: run.maxRow, minCol: run.from, maxCol: run.to });
    }
  }
  return rects;
}

/**
 * The validation rules of every sheet of the content, keyed by the name of the sheet.
 * A rule comes back in the order of the definitions, so the first of them holds a cell
 * two of them name - the way the grid reads it.
 */
export function parseOdsValidations(contentXml: string): Map<string, ValidationRule[]> {
  const result = new Map<string, ValidationRule[]>();
  const definitions = new Map<string, RuleFields>();
  const block = /<table:content-validations\b[^>]*>([\s\S]*?)<\/table:content-validations>/.exec(contentXml)?.[1];
  if (block === undefined) return result;
  for (const match of block.matchAll(/<table:content-validation\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:content-validation>)/g)) {
    const fields = definitionFields(match[1], match[2] ?? '');
    if (fields) definitions.set(getXmlAttr(match[1], 'table:name') ?? '', fields);
  }
  if (definitions.size === 0) return result;

  for (const table of contentXml.matchAll(ODS_TABLE)) {
    const sheet = getXmlAttr(table[1], 'table:name');
    if (!sheet) continue;
    const runs = markedRuns(table[2] ?? '', sheet);
    const rules: ValidationRule[] = [];
    for (const [name, fields] of definitions) {
      for (const rect of rectanglesOf(runs.get(name) ?? [])) rules.push({ ...rect, ...fields });
    }
    if (rules.length > 0) result.set(sheet, rules);
  }
  return result;
}

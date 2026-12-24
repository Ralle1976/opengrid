/**
 * scripts/lib/fileChecks.mjs — what another spreadsheet finds in the downloads: read back with
 * SheetJS in Node, cell by cell against the workbook the browser showed.
 */
import XLSX from 'xlsx';
import { check } from './harness.mjs';
import { ZIP_MAGIC, zipEntry } from './downloads.mjs';
import { address, csvDisagreements, parseUserInput } from './reference.mjs';

const ODS_MIMETYPE = 'application/vnd.oasis.opendocument.spreadsheet';

function at(book, sheet, row, col) {
  return book.Sheets[sheet]?.[XLSX.utils.encode_cell({ r: row, c: col })];
}

/** Sheets under their tab names; returns how many formulas the file carries. */
function checkCells(book, tabNames, raw, format) {
  let formulas = 0;
  raw.forEach((rows, s) =>
    rows.forEach((line, r) =>
      line.forEach((input, c) => {
        const exported = at(book, tabNames[s], r, c);
        const where = `${format} ${tabNames[s]}!${address(r, c)}`;
        if (input === '') {
          check(
            exported?.v == null || exported.v === '',
            `${where} should be empty, holds ${JSON.stringify(exported?.v)}`
          );
        } else if (input.startsWith('=')) {
          formulas += 1;
          check(exported?.f === input.slice(1), `${where} lost its formula ${input}: ${JSON.stringify(exported)}`);
        } else {
          check(exported?.v === parseUserInput(input), `${where} holds ${JSON.stringify(exported?.v)} instead of ${input}`);
        }
      })
    )
  );
  return formulas;
}

function checkSheetNames(book, tabNames, format) {
  check(
    JSON.stringify(book.SheetNames) === JSON.stringify(tabNames),
    `${format} sheets are "${book.SheetNames.join('", "')}", not "${tabNames.join('", "')}"`
  );
}

/** A .xlsx for Excel: a ZIP archive with every sheet, formula and value of the open workbook. */
export function checkXlsx(bytes, { tabNames, raw }) {
  check(bytes.subarray(0, 4).equals(ZIP_MAGIC), 'The .xlsx download is not a ZIP archive');
  const book = XLSX.read(bytes);
  checkSheetNames(book, tabNames, '.xlsx');
  // The look of the sheet travels with the values: the library writes the number format alone,
  // so the fonts and the fills have to be in the file as well.
  const styles = zipEntry(bytes, 'xl/styles.xml');
  check(styles?.includes('<b/>'), 'The .xlsx download lost the bold of the header row');
  check(
    styles?.includes('rgb="FFDDEBF7"'),
    'The .xlsx download lost the colour of the header row'
  );
  check(
    styles?.includes('formatCode="$#,##0.00"'),
    'The .xlsx download lost the currency format of the amounts'
  );
  return { formulas: checkCells(book, tabNames, raw, '.xlsx'), book };
}

/** An .ods for LibreOffice: the OpenDocument package with its sheets, formulas, column widths and number formats. */
export function checkOds(bytes, { tabNames, raw }) {
  check(bytes.subarray(0, 4).equals(ZIP_MAGIC), 'The .ods download is not a ZIP archive');
  check(zipEntry(bytes, 'mimetype') === ODS_MIMETYPE, 'The .ods download does not declare the OpenDocument spreadsheet type');
  const content = zipEntry(bytes, 'content.xml');
  check(content?.includes('style:column-width'), 'The .ods download lost its column widths');
  check(content?.includes('office:value-type="currency"'), 'The .ods download lost its number formats');
  // View settings — the frozen band among them — live in settings.xml, with its manifest entry.
  const settings = zipEntry(bytes, 'settings.xml');
  check(Boolean(settings?.includes('config:name="Tables"')), 'The .ods download carries no view settings (settings.xml)');
  check(
    tabNames.every((name) => settings?.includes(`config:name="${name}"`)),
    'The .ods download does not name every sheet in its view settings'
  );
  check(
    Boolean(zipEntry(bytes, 'META-INF/manifest.xml')?.includes('full-path="settings.xml"')),
    'The .ods download does not declare settings.xml in its manifest'
  );
  const book = XLSX.read(bytes);
  checkSheetNames(book, tabNames, '.ods');
  return { formulas: checkCells(book, tabNames, raw, '.ods'), book };
}

/**
 * The .csv of the active sheet: it has to carry the sheet as the sheet shows it — every field
 * the text of its cell, every row of the file a row of the sheet — and every field has to hold
 * the value the reference engine holds for that cell.
 */
export function checkCsv(bytes, shown, reference, sheet, rows, cols) {
  const problems = csvDisagreements(bytes.toString('utf8'), shown, reference, sheet, rows, cols);
  check(
    problems.length === 0,
    `The .csv download differs from the sheet:\n      ${problems.slice(0, 6).join('\n      ')}`
  );
}

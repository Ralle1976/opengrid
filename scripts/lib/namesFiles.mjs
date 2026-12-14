/**
 * scripts/lib/namesFiles.mjs — two workbooks made elsewhere, each with a name in it, spelled the
 * way the other two spreadsheets spell one: Excel writes it into the part of its workbook, and
 * LibreOffice into a block after the tables of the document. Both say 999 where the name is worth
 * 1000, so that a grid which takes the figure from the file instead of working it out is caught.
 */
import XLSX from 'xlsx';

const FIGURES = [120, 480, 250, 150];

/** What the name is worth once the cells are added. */
export const WORTH = FIGURES.reduce((sum, figure) => sum + figure, 0);

const ENCODE = (text) => new TextEncoder().encode(text);

const MANIFEST =
  '<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">' +
  '<manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.spreadsheet"/>' +
  '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>' +
  '<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/></manifest:manifest>';

// The file library reads no table of an OpenDocument file without a part of styles at its side.
const STYLES =
  '<?xml version="1.0" encoding="UTF-8"?><office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" office:version="1.2"><office:styles/></office:document-styles>';

const content = (rows) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:of="urn:oasis:names:tc:opendocument:xmlns:of:1.2" office:version="1.2">
<office:body><office:spreadsheet><table:table table:name="Sales">${rows}</table:table>
<table:named-expressions><table:named-range table:name="Revenue" table:base-cell-address="$Sales.$A$1" table:cell-range-address="$Sales.$A$1:.$A$4"/></table:named-expressions>
</office:spreadsheet></office:body></office:document-content>`;

/** An XLSX file the file library writes alone: its name, and a second one that points into another file. */
export function excelSpelled() {
  const sheet = XLSX.utils.aoa_to_sheet([...FIGURES.map((figure) => [figure]), [999, 0]]);
  sheet.A5.f = 'SUM(Revenue)';
  sheet.B5.f = 'SUM(Elsewhere)';
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Sales');
  book.Workbook = {
    Names: [
      { Name: 'Revenue', Ref: 'Sales!$A$1:$A$4' },
      { Name: 'Elsewhere', Ref: '[2]Sales!$A$1:$A$4' },
    ],
  };
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
}

/** An ODS file written by hand: a table with a formula that reads the name, and the name after it. */
export function libreofficeSpelled() {
  const cell = (figure, formula = '') =>
    `<table:table-cell ${formula}office:value-type="float" office:value="${figure}"><text:p>${figure}</text:p></table:table-cell>`;
  const rows = [...FIGURES, 999]
    .map((figure, at) => {
      const formula = at === FIGURES.length ? 'table:formula="of:=SUM(Revenue)" ' : '';
      return `<table:table-row>${cell(figure, formula)}</table:table-row>`;
    })
    .join('');
  const zip = XLSX.CFB.utils.cfb_new();
  XLSX.CFB.utils.cfb_add(zip, 'mimetype', ENCODE('application/vnd.oasis.opendocument.spreadsheet'));
  XLSX.CFB.utils.cfb_add(zip, 'META-INF/manifest.xml', ENCODE(MANIFEST));
  XLSX.CFB.utils.cfb_add(zip, 'styles.xml', ENCODE(STYLES));
  XLSX.CFB.utils.cfb_add(zip, 'content.xml', ENCODE(content(rows)));
  return Buffer.from(new Uint8Array(XLSX.CFB.write(zip, { type: 'array', fileType: 'zip' })));
}

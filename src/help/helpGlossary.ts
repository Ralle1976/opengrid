import type { GlossaryTerm } from './helpTypes';

/** The words of a spreadsheet, as this app uses them. */
export const GLOSSARY: readonly GlossaryTerm[] = [
  {
    id: 'workbook',
    term: { en: 'Workbook', de: 'Arbeitsmappe' },
    text: {
      en: 'The whole file: its sheets, names, charts and rules. OpenGrid keeps one workbook open at a time.',
      de: 'Die ganze Datei: ihre Blätter, Namen, Diagramme und Regeln. OpenGrid hält immer eine Arbeitsmappe offen.',
    },
  },
  {
    id: 'sheet',
    term: { en: 'Sheet', de: 'Tabellenblatt' },
    text: {
      en: 'One table of cells in a workbook. The tabs at the lower edge switch between the sheets.',
      de: 'Eine Tabelle von Zellen in einer Arbeitsmappe. Die Reiter am unteren Rand wechseln zwischen den Blättern.',
    },
  },
  {
    id: 'cell',
    term: { en: 'Cell', de: 'Zelle' },
    text: {
      en: 'One field of the sheet, named by its column letter and its row number, as B7. It holds a value, a formula or nothing.',
      de: 'Ein Feld des Blatts, genannt nach seinem Spaltenbuchstaben und seiner Zeilennummer, wie B7. Es enthält einen Wert, eine Formel oder nichts.',
    },
  },
  {
    id: 'active-cell',
    term: { en: 'Active cell', de: 'Aktive Zelle' },
    text: {
      en: 'The cell the cursor stands on. The name box names it, and what you type goes into it.',
      de: 'Die Zelle, auf der der Cursor steht. Das Namensfeld nennt sie, und was man tippt, geht hinein.',
    },
  },
  {
    id: 'range',
    term: { en: 'Range', de: 'Bereich' },
    text: {
      en: 'A block of cells from one corner to the other, written as B3:D5. Many tools act on the selected range.',
      de: 'Ein Block von Zellen von einer Ecke zur anderen, geschrieben als B3:D5. Viele Werkzeuge wirken auf den ausgewählten Bereich.',
    },
  },
  {
    id: 'block',
    term: { en: 'Block', de: 'Block' },
    text: {
      en: 'The filled cells around the cursor, up to the next empty row or column. Ctrl+A selects it before it selects the whole sheet.',
      de: 'Die gefüllten Zellen um den Cursor herum, bis zur nächsten leeren Zeile oder Spalte. Ctrl+A wählt ihn aus, bevor es das ganze Blatt auswählt.',
    },
  },
  {
    id: 'formula',
    term: { en: 'Formula', de: 'Formel' },
    text: {
      en: 'A calculation that starts with =. It may name cells, ranges, functions and other sheets, and shows its result.',
      de: 'Eine Rechnung, die mit = beginnt. Sie darf Zellen, Bereiche, Funktionen und andere Blätter nennen und zeigt ihr Ergebnis.',
    },
  },
  {
    id: 'function',
    term: { en: 'Function', de: 'Funktion' },
    text: {
      en: 'A named calculation such as SUM or PMT that takes arguments in brackets. OpenGrid speaks both the English and the German names.',
      de: 'Eine benannte Rechnung wie SUM oder PMT, die Argumente in Klammern nimmt. OpenGrid spricht die englischen und die deutschen Namen.',
    },
  },
  {
    id: 'reference',
    term: { en: 'Reference', de: 'Bezug' },
    text: {
      en: 'The address a formula reads. It is relative (B3) and moves along when it is copied, or absolute ($B$3) and stays on its cell.',
      de: 'Die Adresse, die eine Formel liest. Er ist relativ (B3) und wandert mit, wenn er kopiert wird, oder absolut ($B$3) und bleibt auf seiner Zelle.',
    },
  },
  {
    id: 'cross-sheet-reference',
    term: { en: 'Cross-sheet reference', de: 'Blattübergreifender Bezug' },
    text: {
      en: 'A reference to a cell of another sheet, written with the sheet\'s name and an exclamation mark: =Summary!B2.',
      de: 'Ein Bezug auf eine Zelle eines anderen Blatts, geschrieben mit dem Namen des Blatts und einem Ausrufezeichen: =Summary!B2.',
    },
  },
  {
    id: 'named-range',
    term: { en: 'Named range', de: 'Benannter Bereich' },
    text: {
      en: 'A name that stands for cells, a value or a formula, so that a formula reads =Tax instead of =Rates!$C$2.',
      de: 'Ein Name, der für Zellen, einen Wert oder eine Formel steht, damit eine Formel =Tax liest statt =Rates!$C$2.',
    },
  },
  {
    id: 'error-value',
    term: { en: 'Error value', de: 'Fehlerwert' },
    text: {
      en: 'What a formula shows when it cannot be computed, as #DIV/0! for a division by zero or #NAME? for a name it does not know.',
      de: 'Das, was eine Formel zeigt, wenn sie nicht zu rechnen ist, wie #DIV/0! bei einer Division durch null oder #NAME? bei einem Namen, den sie nicht kennt.',
    },
  },
  {
    id: 'fill-handle',
    term: { en: 'Fill handle', de: 'Ausfüllgriff' },
    text: {
      en: 'The small square at the lower-right corner of a selection. Dragging it copies or continues the content into the neighbouring cells.',
      de: 'Das kleine Quadrat unten rechts in einer Auswahl. Zieht man es, kopiert oder setzt es den Inhalt in den Nachbarzellen fort.',
    },
  },
  {
    id: 'autofilter',
    term: { en: 'Auto-filter', de: 'AutoFilter' },
    text: {
      en: 'Buttons in the head row of a block that hide the rows whose values do not match the choice.',
      de: 'Knöpfe in der Kopfzeile eines Blocks, die die Zeilen ausblenden, deren Werte nicht der Wahl entsprechen.',
    },
  },
  {
    id: 'conditional-formatting',
    term: { en: 'Conditional formatting', de: 'Bedingte Formatierung' },
    text: {
      en: 'A rule that paints a cell by its value: red above a limit, a bar as long as the number, a colour from green to red.',
      de: 'Eine Regel, die eine Zelle nach ihrem Wert färbt: rot über einer Grenze, ein Balken so lang wie die Zahl, eine Farbe von Grün nach Rot.',
    },
  },
  {
    id: 'data-bar',
    term: { en: 'Data bar', de: 'Datenbalken' },
    text: {
      en: 'A bar in the cell whose length shows how large the value is beside the others of the range.',
      de: 'Ein Balken in der Zelle, dessen Länge zeigt, wie groß der Wert neben den anderen des Bereichs ist.',
    },
  },
  {
    id: 'colour-scale',
    term: { en: 'Colour scale', de: 'Farbskala' },
    text: {
      en: 'A fill between two colours: the smallest value of the range gets one, the largest the other, and the rest lie between.',
      de: 'Eine Füllung zwischen zwei Farben: Der kleinste Wert des Bereichs bekommt die eine, der größte die andere, und die übrigen liegen dazwischen.',
    },
  },
  {
    id: 'freeze-panes',
    term: { en: 'Freeze panes', de: 'Bereiche fixieren' },
    text: {
      en: 'Rows or columns that stay visible while the sheet scrolls under them.',
      de: 'Zeilen oder Spalten, die sichtbar bleiben, während das Blatt unter ihnen scrollt.',
    },
  },
  {
    id: 'merged-cells',
    term: { en: 'Merged cells', de: 'Verbundene Zellen' },
    text: {
      en: 'A block that acts as one cell: one value, one border, one place for the cursor.',
      de: 'Ein Block, der wie eine Zelle wirkt: ein Wert, ein Rahmen, ein Ort für den Cursor.',
    },
  },
  {
    id: 'pivot-table',
    term: { en: 'Pivot table', de: 'Pivot-Tabelle' },
    text: {
      en: 'A summary of a block of data: fields go to rows, columns and values, and the table counts or sums what falls together.',
      de: 'Eine Zusammenfassung eines Datenblocks: Felder gehen auf Zeilen, Spalten und Werte, und die Tabelle zählt oder summiert, was zusammenfällt.',
    },
  },
  {
    id: 'custom-list',
    term: { en: 'Custom list', de: 'Benutzerdefinierte Liste' },
    text: {
      en: 'An order written down once, as the months of a year, that a sort follows instead of the alphabet.',
      de: 'Eine einmal aufgeschriebene Reihenfolge, wie die Monate eines Jahres, der ein Sortieren folgt statt dem Alphabet.',
    },
  },
  {
    id: 'paste-special',
    term: { en: 'Paste special', de: 'Inhalte einfügen' },
    text: {
      en: 'Pasting only parts of what was copied: the values without the formulas, or the formats without the values.',
      de: 'Nur Teile des Kopierten einfügen: die Werte ohne die Formeln oder die Formate ohne die Werte.',
    },
  },
  {
    id: 'number-format',
    term: { en: 'Number format', de: 'Zahlenformat' },
    text: {
      en: 'The way a value reads: 0.25 as 25 %, 1234.5 as €1,234.50, a number as a date. The value itself stays as it is.',
      de: 'Die Art, wie ein Wert gelesen wird: 0,25 als 25 %, 1234,5 als 1.234,50 €, eine Zahl als Datum. Der Wert selbst bleibt, wie er ist.',
    },
  },
  {
    id: 'xlsx',
    term: { en: 'XLSX', de: 'XLSX' },
    text: {
      en: 'The file format of Excel since 2007, standardized as Office Open XML. OpenGrid reads and writes it without Excel.',
      de: 'Das Dateiformat von Excel seit 2007, normiert als Office Open XML. OpenGrid liest und schreibt es ohne Excel.',
    },
  },
  {
    id: 'ods',
    term: { en: 'ODS', de: 'ODS' },
    text: {
      en: 'The OpenDocument format of LibreOffice and OpenOffice. It is an open standard, as PDF is.',
      de: 'Das OpenDocument-Format von LibreOffice und OpenOffice. Es ist ein offener Standard, wie PDF einer ist.',
    },
  },
  {
    id: 'csv',
    term: { en: 'CSV', de: 'CSV' },
    text: {
      en: 'A table as plain text, one row per line, the columns apart by a separator. It holds values only: no formats, no formulas.',
      de: 'Eine Tabelle als reiner Text, eine Zeile pro Linie, die Spalten durch ein Trennzeichen getrennt. Sie enthält nur Werte: keine Formate, keine Formeln.',
    },
  },
  {
    id: 'local-first',
    term: { en: 'Local first', de: 'Lokal zuerst' },
    text: {
      en: 'An app that works on this device and needs no server. OpenGrid makes no network request while it runs.',
      de: 'Eine App, die auf diesem Gerät arbeitet und keinen Server braucht. OpenGrid stellt keine Netzwerkanfrage, während sie läuft.',
    },
  },
  {
    id: 'session',
    term: { en: 'Session and local copy', de: 'Sitzung und lokale Kopie' },
    text: {
      en: 'What the browser keeps of the open workbook. With Keep local copy on, the workbook returns at the next start; Delete all removes it.',
      de: 'Das, was der Browser von der offenen Arbeitsmappe behält. Mit Lokale Kopie behalten kommt die Arbeitsmappe beim nächsten Start zurück; Alles löschen entfernt sie.',
    },
  },
  {
    id: 'formula-injection',
    term: { en: 'Formula injection', de: 'Formel-Injektion' },
    text: {
      en: 'A cell whose text starts with =, +, - or @ and would act as a formula in another program. A CSV export prefixes it with an apostrophe as harmless text, and re-importing that CSV in OpenGrid strips the apostrophe back.',
      de: 'Eine Zelle, deren Text mit =, +, - oder @ beginnt und in einem anderen Programm als Formel wirken würde. Ein CSV-Export setzt ein Apostroph davor und schreibt sie als harmlosen Text; beim erneuten CSV-Import in OpenGrid wird es wieder entfernt.',
    },
  },
  {
    id: 'command-palette',
    term: { en: 'Command palette', de: 'Befehlspalette' },
    text: {
      en: 'The list of every command, opened with Ctrl+K. A part of the name finds the command.',
      de: 'Die Liste aller Befehle, geöffnet mit Ctrl+K. Ein Teil des Namens findet den Befehl.',
    },
  },
];

// The German texts of the print: the page a sheet goes to the paper with, and the limit the
// browser keeps for itself.
import type { printEn } from '../en/print';

export const printDe: Record<keyof typeof printEn, string> = {
  'print.title': 'Drucken und Seitenlayout',
  'print.aria': 'Drucken und Seitenlayout',
  'print.orientation': 'Ausrichtung',
  'print.portrait': 'Hochformat',
  'print.landscape': 'Querformat',
  'print.paper': 'Papier',
  'print.paperA4': 'A4',
  'print.paperLetter': 'Letter',
  'print.margins': 'Ränder',
  'print.marginsNormal': 'Normal',
  'print.marginsWide': 'Breit',
  'print.marginsNarrow': 'Schmal',
  'print.marginsCustom': 'Eigene',
  'print.marginsMm': 'Ränder in Millimetern',
  'print.top': 'Oben',
  'print.bottom': 'Unten',
  'print.left': 'Links',
  'print.right': 'Rechts',
  'print.scaling': 'Skalierung',
  'print.fitWidth': 'An die Breite anpassen',
  'print.fitPage': 'Auf eine Seite anpassen',
  'print.scaleCustom': 'Eigener Maßstab',
  'print.scalePercent': 'Maßstab in Prozent',
  'print.area': 'Druckbereich',
  'print.areaAll': 'Das ganze Blatt',
  'print.areaSelection': 'Die Auswahl ({range})',
  'print.areaSet': 'Der gesetzte Bereich ({range})',
  'print.limits':
    'Der Browser legt die Seiten an und verteilt sie; Kopfzeile, Fußzeile und Seitenumbrüche stellt sein Druckdialog ein. Das Seitenlayout reist in XLSX-Dateien und in der lokal behaltenen Kopie mit; der ODS-Export schreibt es noch nicht.',
  'print.cancel': 'Abbrechen',
  'print.print': 'Drucken',
};

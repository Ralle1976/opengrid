import type { HelpFaq } from './helpTypes';

/** The questions a user brings to the help, with the answer the app gives today. */
export const FAQ: readonly HelpFaq[] = [
  {
    id: 'where-is-my-file',
    question: { en: 'Where is my workbook stored?', de: 'Wo wird meine Arbeitsmappe gespeichert?' },
    answer: {
      en: 'In this browser, and only there. With Keep local copy on, the browser keeps the workbook and restores it at the next start. To have the file somewhere else, export it as XLSX, ODS or CSV.',
      de: 'In diesem Browser, und nur dort. Mit Lokale Kopie behalten hält der Browser die Arbeitsmappe und stellt sie beim nächsten Start wieder her. Um die Datei anderswo zu haben, exportiert man sie als XLSX, ODS oder CSV.',
    },
  },
  {
    id: 'any-network',
    question: { en: 'Does OpenGrid send anything to a server?', de: 'Sendet OpenGrid etwas an einen Server?' },
    answer: {
      en: 'No. The app, its help and its videos come from the same site, and after that the app makes no request. Files are read and written on this device.',
      de: 'Nein. Die App, ihre Hilfe und ihre Videos kommen von derselben Seite, und danach stellt die App keine Anfrage mehr. Dateien werden auf diesem Gerät gelesen und geschrieben.',
    },
  },
  {
    id: 'login-and-password',
    question: {
      en: 'Is there a login, and does sheet protection have a password?',
      de: 'Gibt es einen Login, und hat der Blattschutz ein Kennwort?',
    },
    answer: {
      en: 'No, and that is intended. OpenGrid has no server and no account: nothing is authenticated, because nothing leaves the device. Sheet protection guards against accidental changes; it does not lock the workbook against a person at the device, for whoever sits at it can take the protection off. Keep confidential workbooks on a device only you unlock.',
      de: 'Nein, und das ist gewollt. OpenGrid hat keinen Server und kein Konto: Es wird nichts angemeldet, weil nichts das Gerät verlässt. Der Blattschutz schützt vor versehentlichen Änderungen; er sperrt die Arbeitsmappe nicht gegen eine Person am Gerät, denn wer davor sitzt, kann den Schutz abschalten. Vertrauliche Arbeitsmappen bleiben besser auf einem Gerät, das nur man selbst entsperrt.',
    },
  },
  {
    id: 'name-error',
    question: { en: 'Why does my formula show #NAME??', de: 'Warum zeigt meine Formel #NAME? an?' },
    answer: {
      en: 'The formula names something the engine does not know: a misspelt function, a name that is not defined, or a name a file could not deliver. The function catalogue shows the right spelling in both languages.',
      de: 'Die Formel nennt etwas, das die Engine nicht kennt: eine falsch geschriebene Funktion, ein Name, der nicht definiert ist, oder ein Name, den eine Datei nicht liefern konnte. Der Funktionskatalog zeigt die richtige Schreibweise in beiden Sprachen.',
    },
  },
  {
    id: 'function-language',
    question: { en: 'German or English function names?', de: 'Deutsche oder englische Funktionsnamen?' },
    answer: {
      en: 'Both, at the same time. =SUMME(A1:A3) and =SUM(A1:A3) are the same formula, whichever language the interface has.',
      de: 'Beide, zugleich. =SUMME(A1:A3) und =SUM(A1:A3) sind dieselbe Formel, egal welche Sprache die Oberfläche hat.',
    },
  },
  {
    id: 'excel-files',
    question: { en: 'Can I open my Excel files?', de: 'Kann ich meine Excel-Dateien öffnen?' },
    answer: {
      en: 'Files in .xlsx and .ods open, and .csv and delimited text as well. A file is read by its bytes, not by its name. Macros do not run, external links are not followed, and a formula that could act as a command is kept as text.',
      de: 'Dateien in .xlsx und .ods öffnen, und ebenso .csv und Text mit Trennzeichen. Eine Datei wird nach ihren Bytes gelesen, nicht nach ihrem Namen. Makros laufen nicht, externe Links werden nicht verfolgt, und eine Formel, die als Befehl wirken könnte, bleibt als Text stehen.',
    },
  },
  {
    id: 'file-refused',
    question: { en: 'A file is refused. Why?', de: 'Eine Datei wird abgelehnt. Warum?' },
    answer: {
      en: 'The message names the limit: more than 16 MiB in a file, more than 100 sheets, more than 10,000 rows or 256 columns in a sheet, more than 100,000 cells, or an archive that claims to grow beyond 64 MiB. The open workbook stays as it was.',
      de: 'Die Meldung nennt die Grenze: mehr als 16 MiB in einer Datei, mehr als 100 Blätter, mehr als 10.000 Zeilen oder 256 Spalten in einem Blatt, mehr als 100.000 Zellen oder ein Archiv, das über 64 MiB hinaus wachsen will. Die offene Arbeitsmappe bleibt, wie sie war.',
    },
  },
  {
    id: 'undo',
    question: { en: 'How do I undo a step?', de: 'Wie mache ich einen Schritt rückgängig?' },
    answer: {
      en: 'Ctrl+Z takes the last step back, Ctrl+Y or Ctrl+Shift+Z brings it again. A sort, a pivot and a paste are one step each.',
      de: 'Ctrl+Z nimmt den letzten Schritt zurück, Ctrl+Y oder Ctrl+Shift+Z bringt ihn wieder. Ein Sortieren, eine Pivot-Tabelle und ein Einfügen sind je ein Schritt.',
    },
  },
  {
    id: 'phone',
    question: { en: 'Does OpenGrid work on a phone?', de: 'Funktioniert OpenGrid auf einem Telefon?' },
    answer: {
      en: 'Yes, down to a width of 320 pixels. The top bar stays one row, the lesser buttons move into More, and the buttons keep a size a finger can hit.',
      de: 'Ja, bis zu einer Breite von 320 Pixeln. Die obere Leiste bleibt eine Zeile, die selteneren Knöpfe wandern in Weiteres, und die Knöpfe behalten eine Größe, die ein Finger trifft.',
    },
  },
  {
    id: 'blank-again',
    question: { en: 'How do I get back to a blank sheet?', de: 'Wie komme ich zurück zu einem leeren Blatt?' },
    answer: {
      en: 'Examples & Demos in the top bar offers a blank workbook. Delete all in the top bar also removes what the browser keeps of the open workbook.',
      de: 'Beispiele & Demos in der oberen Leiste bietet eine leere Arbeitsmappe an. Alles löschen in der oberen Leiste entfernt außerdem, was der Browser von der offenen Arbeitsmappe behält.',
    },
  },
  {
    id: 'no-sound',
    question: { en: 'The videos have no voice. Is that intended?', de: 'Die Videos haben keine Stimme. Ist das beabsichtigt?' },
    answer: {
      en: 'Yes. The walkthroughs are silent recordings with captions in German and English; they need no sound to be followed. A spoken track can be added to the same files later.',
      de: 'Ja. Die Anleitungen sind stumme Aufnahmen mit Untertiteln auf Deutsch und Englisch; man braucht keinen Ton, um ihnen zu folgen. Eine gesprochene Spur lässt sich später in dieselben Dateien legen.',
    },
  },
  {
    id: 'missing-pro-tools',
    question: { en: 'Where are data validation, comments, hyperlinks and sheet protection?', de: 'Wo sind Datenvalidierung, Kommentare, Hyperlinks und Blattschutz?' },
    answer: {
      en: 'In the Data, Insert and Home tabs of the ribbon, in the cell context menu and in the command palette (Ctrl+K): Shift+F2 edits a comment, Ctrl+Shift+K opens hyperlinks, and Alt+Down opens a validation dropdown.',
      de: 'In den Reitern Daten, Einfügen und Start des Menübands, im Zell-Kontextmenü und in der Befehlspalette (Ctrl+K): Shift+F2 bearbeitet einen Kommentar, Ctrl+Shift+K öffnet Hyperlinks und Alt+Pfeil nach unten öffnet eine Validierungsliste.',
    },
  },
  {
    id: 'report-a-bug',
    question: { en: 'Where do I report a mistake?', de: 'Wo melde ich einen Fehler?' },
    answer: {
      en: 'In the issues of the repository on GitHub. A security problem goes the way SECURITY.md describes, so that it is not public before it is fixed.',
      de: 'In den Issues des Repository auf GitHub. Ein Sicherheitsproblem geht den Weg, den SECURITY.md beschreibt, damit es nicht öffentlich ist, bevor es behoben ist.',
    },
  },
];

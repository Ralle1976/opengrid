import type { Localized } from './helpTypes';

/**
 * The words only the manual pages beside the app need (public/hilfe.html and public/help.html).
 * `scripts/build-help-pages.mjs` reads them here, so the pages carry no second set of texts.
 * Everything the pages share with the help of the app comes from its catalogue.
 */
export const MANUAL_TEXT = {
  skip: { en: 'Skip to the content', de: 'Zum Inhalt springen' },
  title: { en: 'Manual', de: 'Handbuch' },
  tagline: {
    en: 'Everything the workbench can do, on one page: the keys, the formulas, the functions, the walkthroughs and the answers. These are the texts of the help in the app.',
    de: 'Alles, was die Arbeitsoberfläche kann, auf einer Seite: die Tasten, die Formeln, die Funktionen, die Anleitungen und die Antworten. Das sind die Texte der Hilfe in der App.',
  },
  openApp: { en: 'Open the app', de: 'App öffnen' },
  otherPage: { en: 'Read this page in English', de: 'Diese Seite auf Deutsch lesen' },
  topNav: { en: 'Open the app or change the language', de: 'App öffnen oder die Sprache wechseln' },
  version: { en: 'Version {version}', de: 'Version {version}' },
  contents: { en: 'On this page', de: 'Auf dieser Seite' },
  startTitle: { en: 'The first five minutes', de: 'Die ersten fünf Minuten' },
  startSteps: [
    {
      en: 'Open the app. The sheet waits empty; a click into a cell and the first letters begin the entry.',
      de: 'Die App öffnen. Das Blatt wartet leer; ein Klick in eine Zelle und die ersten Buchstaben beginnen die Eingabe.',
    },
    {
      en: 'Write a formula with = in front, as {formula}. The catalogue of the functions is in the ribbon under Formulas.',
      de: 'Eine Formel beginnt mit =, zum Beispiel {formula}. Der Katalog der Funktionen liegt im Menüband unter Formeln.',
    },
    {
      en: 'Load a finished workbook under Examples & Demos, among them a loan with PMT and a budget with SUMIFS.',
      de: 'Eine fertige Arbeitsmappe unter Beispiele & Demos laden, darunter ein Darlehen mit RMZ und ein Budget mit SUMMEWENNS.',
    },
    {
      en: 'Keep the workbook: turn on Keep local copy, or export it as XLSX, ODS or CSV. Nothing leaves the browser.',
      de: 'Die Arbeitsmappe sichern: Lokal speichern einschalten oder als XLSX, ODS oder CSV exportieren. Nichts verlässt den Browser.',
    },
    {
      en: 'Press F1 or the ? in the top bar for the help center. It searches the keys, the formulas and every function.',
      de: 'F1 oder das ? in der oberen Leiste öffnet das Hilfe-Center. Es durchsucht die Tasten, die Formeln und jede Funktion.',
    },
  ] as Localized[],
  keyColumn: { en: 'Key', de: 'Taste' },
  commandColumn: { en: 'Command', de: 'Befehl' },
  formulaColumn: { en: 'Formula', de: 'Formel' },
  formulaNote: {
    en: 'Each formula goes into the active cell from the help in the app, which also opens the example workbook it belongs to.',
    de: 'Jede Formel geht aus der Hilfe in der App in die aktive Zelle; die Hilfe öffnet auch die Beispiel-Arbeitsmappe, zu der sie gehört.',
  },
  walkthroughsTitle: { en: 'Walkthroughs', de: 'Anleitungen' },
  length: { en: 'Length', de: 'Länge' },
  transcript: { en: 'Transcript (WebVTT)', de: 'Mitschrift (WebVTT)' },
  indexTitle: { en: 'Index', de: 'Register' },
  shownInVideo: { en: 'Shown in the walkthrough', de: 'In der Anleitung gezeigt' },
  inTheWiki: { en: 'In the wiki', de: 'Im Wiki' },
  footnote: {
    en: 'This page holds the same texts as the help center of the app, which also searches them.',
    de: 'Diese Seite enthält dieselben Texte wie das Hilfe-Center der App, das sie auch durchsucht.',
  },
  openHelp: { en: 'Open the help center', de: 'Hilfe-Center öffnen' },
  wikiTitle: { en: 'The wiki of the project', de: 'Das Wiki des Projekts' },
} as const;

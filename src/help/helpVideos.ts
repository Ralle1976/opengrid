import rawManifest from './videoManifest.json';
import type { HelpVideo } from './helpTypes';

/** What the recorder wrote for one walkthrough. The drift gate holds it against the files. */
export interface VideoTrack {
  id: string;
  /** The path under the root of the site, without an extension: videos/01-first-steps. */
  file: string;
  poster: string;
  duration: number;
  width: number;
  height: number;
  bytes: { mp4: number; webm: number };
  sha256: { mp4: string; webm: string };
  /** The caption files, in the two languages. */
  captions: { de: string; en: string };
  /** The passages of the walkthrough: when a caption starts and what it says. */
  steps: { at: number; en: string; de: string }[];
}

export interface VideoManifest {
  version: number;
  /** `mode` is "silent": the walkthroughs carry captions instead of a voice. */
  audio: { mode: string; note: string };
  videos: VideoTrack[];
}

export const VIDEO_MANIFEST: VideoManifest = rawManifest;

/** The recorded track of a walkthrough; undefined where this installation has none. */
export const trackOf = (videoId: string): VideoTrack | undefined =>
  VIDEO_MANIFEST.videos.find((track) => track.id === videoId);

/** A length in seconds as minutes and seconds, as 1:05. */
export const formatDuration = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/**
 * The walkthroughs, in the order of their file names. `scripts/record-walkthroughs.mjs` records
 * them from the scenarios in scripts/walkthroughs and writes what it wrote into the manifest.
 */
export const HELP_VIDEOS: readonly HelpVideo[] = [
  {
    id: 'first-steps',
    number: 1,
    title: { en: 'First steps: the sheet', de: 'Erste Schritte: das Tabellenblatt' },
    summary: {
      en: 'Writing into cells, selecting a range, the name box and the sheets at the lower edge.',
      de: 'In Zellen schreiben, einen Bereich auswählen, das Namensfeld und die Blätter am unteren Rand.',
    },
    features: ['grid-basics', 'formula-bar', 'sheet-tabs', 'formatting'],
  },
  {
    id: 'formulas',
    number: 2,
    title: { en: 'Formulas and functions', de: 'Formeln und Funktionen' },
    summary: {
      en: 'A sum over a range, a function from the catalogue, and a formula that reaches into another sheet.',
      de: 'Eine Summe über einen Bereich, eine Funktion aus dem Katalog und eine Formel, die auf ein anderes Blatt greift.',
    },
    features: ['formula-bar', 'formulas-functions', 'fill-handle'],
  },
  {
    id: 'conditional-formatting',
    number: 3,
    title: { en: 'Conditional formatting', de: 'Bedingte Formatierung' },
    summary: {
      en: 'A rule that paints cells by their value, a data bar and a colour scale.',
      de: 'Eine Regel, die Zellen nach ihrem Wert färbt, ein Datenbalken und eine Farbskala.',
    },
    features: ['conditional-formatting', 'cf-parity'],
  },
  {
    id: 'pivot-table',
    number: 4,
    title: { en: 'A pivot table from a block of data', de: 'Eine Pivot-Tabelle aus einem Datenblock' },
    summary: {
      en: 'Fields to rows, columns and values, and a refresh after the source changes.',
      de: 'Felder zu Zeilen, Spalten und Werten, und das Neuaufbau, nachdem die Quelle sich ändert.',
    },
    features: ['pivot-tables'],
  },
  {
    id: 'sort-filter-charts',
    number: 5,
    title: { en: 'Sort, filter and chart', de: 'Sortieren, filtern und ein Diagramm' },
    summary: {
      en: 'Sorting on several levels, the auto-filter with its column lists, and a chart over the result.',
      de: 'Sortieren über mehrere Ebenen, der AutoFilter mit seinen Spaltenlisten und ein Diagramm über dem Ergebnis.',
    },
    features: ['sort', 'autofilter', 'charts'],
  },
  {
    id: 'offline-export',
    number: 6,
    title: { en: 'Export as XLSX and ODS, offline', de: 'Export als XLSX und ODS, offline' },
    summary: {
      en: 'The workbook as an Excel file and as an OpenDocument file, written on this device.',
      de: 'Die Arbeitsmappe als Excel-Datei und als OpenDocument-Datei, auf diesem Gerät geschrieben.',
    },
    features: ['export', 'offline-privacy'],
  },
];

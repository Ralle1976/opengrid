/** A text in the two languages of the interface. The compiler refuses a language left out. */
export interface Localized {
  en: string;
  de: string;
}

export type HelpLocale = 'en' | 'de';

/** The wave of the roadmap a function arrived in; the reference lists them by it. */
export type HelpWave = 'Base' | 'G2' | 'G3' | 'G4' | 'G5';

/**
 * `live`: a ribbon, a menu or a key opens it. `pending`: its code is in the repository, but
 * nothing opens it yet — the help says that, instead of describing what is not there.
 */
export type HelpStatus = 'live' | 'pending';

export interface HelpFeature {
  /** Stable, in kebab case: the manual and the wiki anchor to it. */
  id: string;
  wave: HelpWave;
  status: HelpStatus;
  title: Localized;
  /** What it does for the user, in one or two sentences. */
  summary: Localized;
  /** Where the user finds it: the tab of the ribbon, a menu, a key. */
  where: Localized;
  /** The commands that open it. Their chords come from the registry, never from here. */
  commandIds?: string[];
  /** The steps of the usual way, in order; only where the way has more than one step. */
  steps?: Localized[];
  /** The files under src/components that carry it, without their extension. */
  components: string[];
  /** The criteria of docs/ACCEPTANCE_TESTS.md that pin the function down. */
  acceptance: string[];
  /** The page of the wiki that explains it in depth. */
  doc: string;
  video?: string;
}

export interface GlossaryTerm {
  id: string;
  term: Localized;
  text: Localized;
}

export interface HelpFaq {
  id: string;
  question: Localized;
  answer: Localized;
}

/** A walkthrough. The recorder writes the files; the manifest says what it wrote. */
export interface HelpVideo {
  id: string;
  /** The number of the file name, `01` to `06`. */
  number: number;
  title: Localized;
  summary: Localized;
  /** The functions of the help the recording shows. */
  features: string[];
}

export interface WikiPage {
  /** The file name under docs/wiki, without the extension. */
  file: string;
  title: Localized;
}

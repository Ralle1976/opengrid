import { DATA_FEATURES } from './helpFeaturesData';
import { GRID_FEATURES } from './helpFeaturesGrid';
import { WAVE_FEATURES } from './helpFeaturesWaves';
import type { HelpFeature, HelpLocale, Localized, WikiPage } from './helpTypes';

// One door to the content of the help, for the app and for the pages built from it.
export { FAQ } from './helpFaq';
export { FORMULA_RECIPES } from './helpFormulas';
export { GRID_KEYS } from './helpGridKeys';
export { GLOSSARY } from './helpGlossary';
export { HELP_VIDEOS, VIDEO_MANIFEST, formatDuration, trackOf } from './helpVideos';

/** The wiki of the repository on GitHub. Its pages are the files under docs/wiki. */
export const WIKI_BASE = 'https://github.com/Ralle1976/opengrid/wiki';

export const WIKI_PAGES: readonly WikiPage[] = [
  { file: 'Home', title: { en: 'Home', de: 'Start' } },
  { file: 'Schnellstart', title: { en: 'Quick start', de: 'Schnellstart' } },
  { file: 'Formeln-und-Datenanalyse', title: { en: 'Formulas and data analysis', de: 'Formeln und Datenanalyse' } },
  { file: 'Excel-Pro-Features-G4', title: { en: 'Excel Pro features (G4)', de: 'Excel-Pro-Funktionen (G4)' } },
  { file: 'Import-Export-XLSX-ODS', title: { en: 'Import and export: XLSX and ODS', de: 'Import und Export: XLSX und ODS' } },
  { file: 'Tastenkuerzel', title: { en: 'Shortcuts', de: 'Tastenkürzel' } },
  { file: 'Datenschutz-und-Architektur', title: { en: 'Privacy and architecture', de: 'Datenschutz und Architektur' } },
];

/** The manual, a static page beside the app in the language of the interface. */
export const MANUAL_PAGES: Record<HelpLocale, string> = { de: 'hilfe.html', en: 'help.html' };

export const FEATURES: readonly HelpFeature[] = [...GRID_FEATURES, ...DATA_FEATURES, ...WAVE_FEATURES];
export const LIVE_FEATURES: readonly HelpFeature[] = FEATURES.filter((feature) => feature.status === 'live');
export const PENDING_FEATURES: readonly HelpFeature[] = FEATURES.filter((feature) => feature.status === 'pending');

/**
 * The criteria of the acceptance list that name a gate of the repository. They prove the app;
 * they are no function a user could look for, so no help entry claims them.
 */
export const PROCESS_CRITERIA: readonly string[] = [
  'AT-10', 'AT-11', 'AT-25', 'AT-26', 'AT-27', 'AT-28', 'AT-69', 'AT-79', 'AT-80',
];

export type HelpTabId = 'shortcuts' | 'formulas' | 'videos' | 'glossary';

export const HELP_TABS: readonly { id: HelpTabId; labelKey: string }[] = [
  { id: 'shortcuts', labelKey: 'help.tab.shortcuts' },
  { id: 'formulas', labelKey: 'help.tab.formulas' },
  { id: 'videos', labelKey: 'help.tab.videos' },
  { id: 'glossary', labelKey: 'help.tab.glossary' },
];

export const DEFAULT_HELP_TAB: HelpTabId = 'shortcuts';

const TAB_IDS: ReadonlySet<string> = new Set(HELP_TABS.map((tab) => tab.id));

/** The tab an address names, as #videos in ?help=1#videos; anything else is the first tab. */
export function isHelpTab(value: string | null | undefined): value is HelpTabId {
  return typeof value === 'string' && TAB_IDS.has(value);
}

export const pick = (locale: HelpLocale, text: Localized): string => text[locale];

export const wikiUrl = (file: string): string => `${WIKI_BASE}/${file}`;

export const featureById = (id: string): HelpFeature | undefined => FEATURES.find((feature) => feature.id === id);

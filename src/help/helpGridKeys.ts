import type { Localized } from './helpTypes';

/** A key of the grid. The German spells the keys the way its texts do: Ctrl and Shift, but Pos1 and Bild auf. */
export interface GridKey {
  id: string;
  keys: Localized;
  label: Localized;
}

/** The keys the grid answers while no edit is open. The registry names the chords of the commands. */
export const GRID_KEYS: readonly GridKey[] = [
  {
    id: 'move',
    keys: { en: 'Arrow keys / Tab / Enter', de: 'Pfeiltasten / Tab / Enter' },
    label: { en: 'Move and step through the cells', de: 'Durch die Zellen gehen' },
  },
  {
    id: 'jump',
    keys: { en: 'Ctrl + Arrow', de: 'Ctrl + Pfeil' },
    label: { en: 'Jump to the edge of a block', de: 'Zum Rand eines Blocks springen' },
  },
  {
    id: 'extend',
    keys: { en: 'Shift + Arrow / Drag', de: 'Shift + Pfeil / Ziehen' },
    label: { en: 'Extend the selection', de: 'Auswahl erweitern' },
  },
  {
    id: 'block',
    keys: { en: 'Ctrl + A', de: 'Ctrl + A' },
    label: {
      en: 'Select the block, then the whole sheet',
      de: 'Den Block auswählen, dann das ganze Blatt',
    },
  },
  {
    id: 'edge',
    keys: { en: 'Home / End', de: 'Pos1 / Ende' },
    label: {
      en: 'First or last column; with Ctrl a corner of the sheet',
      de: 'Erste oder letzte Spalte; mit Ctrl eine Ecke des Blatts',
    },
  },
  {
    id: 'page',
    keys: { en: 'PageUp / PageDown', de: 'Bild auf / Bild ab' },
    label: { en: 'Ten rows up or down', de: 'Zehn Zeilen nach oben oder unten' },
  },
  {
    id: 'go-to',
    keys: { en: 'Name box + Enter', de: 'Namensfeld + Enter' },
    label: {
      en: 'Go to an address or a named range',
      de: 'Zu einer Adresse oder einem Namen springen',
    },
  },
  {
    id: 'edit',
    keys: { en: 'F2 / Double-click / Type', de: 'F2 / Doppelklick / Tippen' },
    label: { en: 'Edit the active cell', de: 'Aktive Zelle bearbeiten' },
  },
  {
    id: 'cancel',
    keys: { en: 'Escape', de: 'Escape' },
    label: { en: 'End the edit, dismiss a message', de: 'Eingabe beenden, Hinweis schließen' },
  },
  {
    id: 'undo',
    keys: { en: 'Ctrl + Z / Ctrl + Y', de: 'Ctrl + Z / Ctrl + Y' },
    label: { en: 'Undo and redo', de: 'Rückgängig und wiederholen' },
  },
  {
    id: 'clear',
    keys: { en: 'Delete / Backspace', de: 'Entf / Rücktaste' },
    label: { en: 'Clear the selected cells', de: 'Ausgewählte Zellen leeren' },
  },
];

// The interface texts of OpenGrid, in German, in five catalogues by area of the app. Same keys as
// `en` — the compiler and the parity test hold them together.

import type { Messages } from './messages';
import { shellDe } from './catalogues/de/shell';
import { workbenchDe } from './catalogues/de/workbench';
import { dataDe } from './catalogues/de/data';
import { sortingDe } from './catalogues/de/sorting';
import { printDe } from './catalogues/de/print';

export const de: Messages = {
  ...shellDe,
  ...workbenchDe,
  ...dataDe,
  ...sortingDe,
  ...printDe,
};
